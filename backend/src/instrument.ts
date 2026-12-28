import * as Sentry from "@sentry/nestjs";

process.setSourceMapsEnabled(true);

const dsn = process.env.SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.SENTRY_ENVIRONMENT ?? process.env.NODE_ENV ?? "development",
    release: process.env.SENTRY_RELEASE,
    tracesSampleRate: 0.05,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
      frameContextLines: 0,
    },
    // Sentry 11.0.0-rc.0 wraps ioredis 5.10.1 sendCommand in a traced
    // promise. Pipeline.exec (also used by BullMQ) observes the original
    // commands, not those wrapper promises: a socket close can therefore
    // produce unhandled rejections even when the pipeline result is handled.
    // Keep global error capture and application logging; omit only Redis
    // automatic spans until the installed integration is compatible.
    integrations: (defaults) => [
      ...defaults.filter((integration) => integration.name !== "Redis"),
      Sentry.nestIntegration(),
      Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] }),
    ],
    beforeSend(event) {
      // Drop ENOENT filesystem errors — caused by bot/scanner probes for non-existent paths
      const exceptions = event.exception?.values ?? [];
      if (exceptions.some((e) => e.value?.includes("ENOENT"))) {
        return null;
      }

      if (event.request) {
        delete event.request.data;
        delete event.request.cookies;
        delete event.request.headers;
      }
      return event;
    },
  });
}
