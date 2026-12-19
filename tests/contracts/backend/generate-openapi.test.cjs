const assert = require("node:assert/strict");
const { readFileSync, readdirSync } = require("node:fs");
const { resolve } = require("node:path");
const { test } = require("node:test");
const { loadSwaggerMetadata } = require("../../../backend/scripts/generate-openapi");

test("source generator loads configured Swagger metadata without application bootstrap", async () => {
  const root = resolve(require("node:path").resolve(__dirname, "../../../backend/test/contracts"), "../..");
  const temporaryFiles = () =>
    readdirSync(root).filter((name) => name.startsWith(".openapi-metadata-"));
  const before = temporaryFiles();
  await loadSwaggerMetadata();

  const {
    Body,
    Controller,
    Get,
    Module,
    Patch,
    Post,
    Query,
  } = require("@nestjs/common");
  const { NestFactory } = require("@nestjs/core");
  const { DocumentBuilder, SwaggerModule } = require("@nestjs/swagger");
  const { WalletChallengeDto } = require("../../../backend/src/auth/auth.dto");
  const {
    ContentLocaleQueryDto,
  } = require("../../../backend/src/communications/communications.dto");
  const {
    UpdateLoanPlanDto,
    UpdateMiningPlanDto,
  } = require("../../../backend/src/admin/admin.dto");
  class ContractController {
    challenge(body) {
      return body;
    }
    content(query) {
      return query;
    }
    updateMining(body) {
      return body;
    }
    updateLoan(body) {
      return body;
    }
  }
  Controller("contract")(ContractController);
  for (const [name, decorator, parameter, type] of [
    ["challenge", Post(), Body(), WalletChallengeDto],
    ["content", Get(), Query(), ContentLocaleQueryDto],
    ["updateMining", Patch(), Body(), UpdateMiningPlanDto],
    ["updateLoan", Patch(), Body(), UpdateLoanPlanDto],
  ]) {
    decorator(
      ContractController.prototype,
      name,
      Object.getOwnPropertyDescriptor(ContractController.prototype, name),
    );
    parameter(ContractController.prototype, name, 0);
    Reflect.defineMetadata(
      "design:paramtypes",
      [type],
      ContractController.prototype,
      name,
    );
  }
  class ContractModule {}
  Module({ controllers: [ContractController] })(ContractModule);
  const app = await NestFactory.create(ContractModule, {
    logger: false,
    preview: true,
  });
  try {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().build(),
    );
    const wallet = document.components.schemas.WalletChallengeDto;
    assert.equal(wallet.properties.address.type, "string");
    assert.equal(wallet.properties.chainId.type, "number");
    assert.equal(wallet.properties.chainId.minimum, 1);
    assert.deepEqual(wallet.required, ["address", "chainId"]);
    const locale = document.paths["/contract"].get.parameters.find(
      (entry) => entry.name === "locale",
    );
    assert.equal(locale.in, "query");
    assert.equal(locale.required, false);
    assert.equal(locale.schema.minLength, 2);
    for (const name of ["UpdateMiningPlanDto", "UpdateLoanPlanDto"]) {
      const update = document.components.schemas[name];
      assert.ok(Object.keys(update.properties).length > 0);
      assert.equal(update.required?.length ?? 0, 0);
    }
  } finally {
    await app.close();
  }
  assert.deepEqual(temporaryFiles(), before);
});


test("committed OpenAPI contract exactly reflects registered NestJS controllers and DTOs", async () => {
  await loadSwaggerMetadata();
  const { AppModule } = require("../../../backend/src/app.module");
  const { NestFactory } = require("@nestjs/core");
  const { DocumentBuilder, SwaggerModule } = require("@nestjs/swagger");
  const app = await NestFactory.create(AppModule, {
    logger: false,
    preview: true,
  });
  try {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle("NEXI API")
        .setDescription("NEXI application and Admin API contract")
        .setVersion("1.0")
        .addBearerAuth()
        .build(),
    );
    const artifact = JSON.parse(
      readFileSync(resolve(require("node:path").resolve(__dirname, "../../../backend/test/contracts"), "../../../docs/contracts/openapi.json"), "utf8"),
    );
    assert.deepEqual(document, artifact, "Generated API artifact has drifted from source");
    const evidence = document.paths["/admin/kyc/{userId}/evidence/{side}"].get;
    const support = document.paths["/admin/messages/{recipientId}/attachments/{id}"].get;
    assert.deepEqual(evidence.parameters.filter((p) => p.name === "attemptId"), [{
      name: "attemptId", in: "query", required: false,
      schema: { type: "string", format: "uuid" },
      description: "Review attempt whose private evidence is requested.",
    }]);
    assert.ok(!support.parameters.some((p) => p.name === "attemptId"));
    const status = document.paths["/kyc/status"].get.responses["200"].content["application/json"].schema;
    assert.equal(status.additionalProperties, false);
    assert.ok(status.properties.status.enum.includes("MORE_INFO_REQUESTED"));
    assert.equal(status.properties.attemptNumber.minimum, 1);

    const schemas = document.components.schemas;
    assert.equal(schemas.CreateMiningPlanDto.properties.dailyYield.type, "string");
    assert.equal(schemas.CreateLoanPlanDto.properties.interestRate.type, "string");
    assert.ok(schemas.UpdateFeatureFlagDto.required.includes("idempotencyKey"));
    const revoke = document.paths["/admin/users/{id}/sessions/revoke"].post;
    assert.deepEqual(revoke.responses["201"].content["application/json"].schema.required, [
      "ok", "auditId", "count",
    ]);
  } finally {
    await app.close();
  }
});
