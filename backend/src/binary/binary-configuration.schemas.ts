// Shared wire schemas for existing configuration reads and mutation receipts.
import type { SchemaObject } from "@nestjs/swagger";

export const binaryConfigurationListSchema: SchemaObject = {
  "type": "array",
  "items": {
    "type": "object",
    "required": [
      "id",
      "pair",
      "durationSeconds",
      "payoutRate",
      "lossRate",
      "minStake",
      "maxStake",
      "settlementDelaySeconds",
      "version",
      "enabled",
      "createdAt",
      "updatedAt"
    ],
    "properties": {
      "id": {
        "type": "string"
      },
      "pair": {
        "type": "string"
      },
      "durationSeconds": {
        "type": "integer"
      },
      "payoutRate": {
        "oneOf": [
          {
            "type": "string"
          },
          {
            "type": "number"
          }
        ]
      },
      "lossRate": {
        "type": "string"
      },
      "minStake": {
        "type": "string"
      },
      "maxStake": {
        "type": "string"
      },
      "settlementDelaySeconds": {
        "type": "integer"
      },
      "version": {
        "type": "integer"
      },
      "enabled": {
        "oneOf": [
          {
            "type": "boolean"
          },
          {
            "type": "integer",
            "enum": [
              0,
              1
            ]
          }
        ]
      },
      "createdAt": {
        "type": "string"
      },
      "updatedAt": {
        "type": "string"
      },
      "pairEnabled": {
        "type": "boolean"
      }
    }
  }
};

export const binaryGlobalConfigurationSchema: SchemaObject = {
  "type": "object",
  "required": [
    "version",
    "durations"
  ],
  "properties": {
    "version": {
      "type": "integer"
    },
    "durations": {
      "type": "array",
      "items": {
        "type": "object",
        "required": [
          "durationSeconds",
          "payoutRate",
          "minStake",
          "maxStake",
          "enabled"
        ],
        "properties": {
          "durationSeconds": {
            "type": "integer"
          },
          "payoutRate": {
            "type": "number"
          },
          "minStake": { "type": "string" },
          "maxStake": { "type": "string" },
          "enabled": {
            "type": "boolean"
          }
        }
      }
    }
  }
};

export const binaryGlobalConfigurationUpdateSchema: SchemaObject = {
  "type": "object",
  "required": [
    "version",
    "durations",
    "auditId",
    "replayed"
  ],
  "properties": {
    "version": {
      "type": "integer"
    },
    "durations": {
      "type": "array",
      "items": {
        "type": "object",
        "required": [
          "durationSeconds",
          "payoutRate",
          "minStake",
          "maxStake",
          "enabled"
        ],
        "properties": {
          "durationSeconds": {
            "type": "integer"
          },
          "payoutRate": {
            "type": "number"
          },
          "minStake": { "type": "string" },
          "maxStake": { "type": "string" },
          "enabled": {
            "type": "boolean"
          }
        }
      }
    },
    "auditId": {
      "type": "string"
    },
    "replayed": {
      "type": "boolean"
    }
  }
};

export const binaryConfigurationUpdateSchema: SchemaObject = {
  "oneOf": [
    {
      "type": "object",
      "required": [
        "id",
        "pair",
        "durationSeconds",
        "payoutRate",
        "lossRate",
        "minStake",
        "maxStake",
        "settlementDelaySeconds",
        "version",
        "enabled",
        "createdAt",
        "updatedAt"
      ],
      "properties": {
        "id": {
          "type": "string"
        },
        "pair": {
          "type": "string"
        },
        "durationSeconds": {
          "type": "integer"
        },
        "payoutRate": {
          "oneOf": [
            {
              "type": "string"
            },
            {
              "type": "number"
            }
          ]
        },
        "lossRate": {
          "type": "string"
        },
        "minStake": {
          "type": "string"
        },
        "maxStake": {
          "type": "string"
        },
        "settlementDelaySeconds": {
          "type": "integer"
        },
        "version": {
          "type": "integer"
        },
        "enabled": {
          "oneOf": [
            {
              "type": "boolean"
            },
            {
              "type": "integer",
              "enum": [
                0,
                1
              ]
            }
          ]
        },
        "createdAt": {
          "type": "string"
        },
        "updatedAt": {
          "type": "string"
        },
        "auditId": {
          "type": "string"
        },
        "replayed": {
          "type": "boolean"
        }
      }
    },
    {
      "type": "object",
      "required": [
        "ok",
        "auditId",
        "replayed"
      ],
      "properties": {
        "ok": {
          "type": "boolean",
          "enum": [
            true
          ]
        },
        "auditId": {
          "type": "string"
        },
        "replayed": {
          "type": "boolean",
          "enum": [
            true
          ]
        }
      }
    }
  ]
};

export const publicBinaryConfigurationSchema: SchemaObject = {
  "type": "object",
  "required": [
    "durations",
    "configurations"
  ],
  "properties": {
    "durations": {
      "type": "array",
      "items": {
        "type": "integer"
      }
    },
    "configurations": {
      "type": "array",
      "items": {
        "type": "object",
        "required": [
          "id",
          "pair",
          "durationSeconds",
          "payoutRate",
          "lossRate",
          "minStake",
          "maxStake",
          "settlementDelaySeconds",
          "version",
          "enabled",
          "createdAt",
          "updatedAt"
        ],
        "properties": {
          "id": {
            "type": "string"
          },
          "pair": {
            "type": "string"
          },
          "durationSeconds": {
            "type": "integer"
          },
          "payoutRate": {
            "oneOf": [
              {
                "type": "string"
              },
              {
                "type": "number"
              }
            ]
          },
          "lossRate": {
            "type": "string"
          },
          "minStake": {
            "type": "string"
          },
          "maxStake": {
            "type": "string"
          },
          "settlementDelaySeconds": {
            "type": "integer"
          },
          "version": {
            "type": "integer"
          },
          "enabled": {
            "oneOf": [
              {
                "type": "boolean"
              },
              {
                "type": "integer",
                "enum": [
                  0,
                  1
                ]
              }
            ]
          },
          "createdAt": {
            "type": "string"
          },
          "updatedAt": {
            "type": "string"
          },
          "pairEnabled": {
            "type": "boolean"
          }
        }
      }
    }
  }
};
