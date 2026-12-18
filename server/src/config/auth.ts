import { betterAuth, type Auth, type BetterAuthOptions } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { bearer } from "better-auth/plugins";
import { MongoClient } from "mongodb";

type BetterAuthInstance = Auth<BetterAuthOptions>;

let auth: BetterAuthInstance | undefined;

export const connectAuthDatabase = async (): Promise<MongoClient> => {
  const mongodbUri = process.env.MONGODB_URI;
  const secret = process.env.BETTER_AUTH_SECRET;
  const baseURL = process.env.BETTER_AUTH_URL;

  if (!mongodbUri) {
    throw new Error("MONGODB_URI is not defined in environment variables");
  }

  if (!secret) {
    throw new Error("BETTER_AUTH_SECRET is not defined in environment variables");
  }

  if (!baseURL) {
    throw new Error("BETTER_AUTH_URL is not defined in environment variables");
  }

  const client = new MongoClient(mongodbUri);
  await client.connect();

  auth = betterAuth<BetterAuthOptions>({
    database: mongodbAdapter(client.db(), { client }),
    secret,
    baseURL,
    emailAndPassword: {
      enabled: true,
    },
    user: {
      additionalFields: {
        role: {
          type: "string",
          required: false,
          defaultValue: "customer",
          input: false,
        },
      },
    },
    plugins: [bearer()],
  });

  return client;
};

export const getAuth = (): BetterAuthInstance => {
  if (!auth) {
    throw new Error("Better Auth has not been initialized");
  }

  return auth;
};
