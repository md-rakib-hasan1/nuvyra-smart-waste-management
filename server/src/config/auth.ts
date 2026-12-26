import { betterAuth, type Auth, type BetterAuthOptions } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { bearer } from "better-auth/plugins";
import { MongoClient, ObjectId } from "mongodb";

type BetterAuthInstance = Auth<BetterAuthOptions>;

let auth: BetterAuthInstance | undefined;
let authMongoClient: MongoClient | undefined;

export const connectAuthDatabase = async (): Promise<MongoClient> => {
  const mongodbUri = process.env.MONGODB_URI;
  const secret = process.env.BETTER_AUTH_SECRET;
  const baseURL = process.env.BETTER_AUTH_URL;
  const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

  const trustedOrigins = (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter((origin) => origin.length > 0);

  if (!mongodbUri) {
    throw new Error("MONGODB_URI is not defined in environment variables");
  }

  if (!secret) {
    throw new Error("BETTER_AUTH_SECRET is not defined in environment variables");
  }

  if (!baseURL) {
    throw new Error("BETTER_AUTH_URL is not defined in environment variables");
  }

  if (Boolean(googleClientId) !== Boolean(googleClientSecret)) {
    throw new Error(
      "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must both be configured"
    );
  }

  const client = new MongoClient(mongodbUri);
  await client.connect();
  authMongoClient = client;

 auth = betterAuth<BetterAuthOptions>({
  database: mongodbAdapter(client.db(), { client }),
  secret,
  baseURL,
  trustedOrigins,
    emailAndPassword: {
      enabled: true,
    },
    socialProviders:
      googleClientId && googleClientSecret
        ? {
            google: {
              clientId: googleClientId,
              clientSecret: googleClientSecret,
            },
          }
        : undefined,
    user: {
      additionalFields: {
        role: {
          type: "string",
          required: false,
          defaultValue: "customer",
          input: false,
        },
        phoneNumber: {
          type: "string",
          required: false,
        },
        isActive: {
          type: "boolean",
          required: false,
          defaultValue: true,
          input: false,
          returned: false,
        },
      },
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            if (!ObjectId.isValid(session.userId)) {
              return;
            }

            const operator = await client
              .db()
              .collection("user")
              .findOne(
                {
                  _id: new ObjectId(session.userId),
                  role: "operator",
                },
                { projection: { isActive: 1 } }
              );

            if (operator?.isActive === false) {
              return false;
            }
          },
        },
      },
    },
    plugins: [bearer()],
  });

  return client;
};

export const getAuthDatabase = () => {
  if (!authMongoClient) {
    throw new Error("Better Auth database has not been connected");
  }

  return authMongoClient.db();
};

export const getAuth = (): BetterAuthInstance => {
  if (!auth) {
    throw new Error("Better Auth has not been initialized");
  }

  return auth;
};
