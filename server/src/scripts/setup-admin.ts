import "dotenv/config";
import type { Document } from "mongodb";
import { connectAuthDatabase, getAuth } from "../config/auth.js";
import { setServers } from "node:dns";

setServers(["1.1.1.1", "8.8.8.8"]);

interface AuthUserDocument extends Document {
  email: string;
  role?: string;
}

class SetupError extends Error {}

const setupInitialAdmin = async (): Promise<void> => {
  const client = await connectAuthDatabase();

  try {
    const users = client.db().collection<AuthUserDocument>("user");

    if (await users.findOne({ role: "admin" }, { projection: { _id: 1 } })) {
      console.log("An Admin account already exists; no account was created.");
      return;
    }

    const name = process.env.INITIAL_ADMIN_NAME?.trim();
    const email = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.INITIAL_ADMIN_PASSWORD;

    if (!name) {
      throw new SetupError("INITIAL_ADMIN_NAME is required.");
    }
    if (!email) {
      throw new SetupError("INITIAL_ADMIN_EMAIL is required.");
    }
    if (!password) {
      throw new SetupError("INITIAL_ADMIN_PASSWORD is required.");
    }

    if (await users.findOne({ email }, { projection: { _id: 1 } })) {
      console.log(
        "The configured email already belongs to an account; no account was created."
      );
      return;
    }

    const result = await getAuth().api.signUpEmail({
      body: { name, email, password },
    });

    const createdUser = await users.findOne(
      { email },
      { projection: { _id: 1, role: 1 } }
    );

    if (!createdUser || createdUser._id.toString() !== result.user.id) {
      throw new SetupError("Unable to verify that signup created a new account.");
    }

    if (await users.findOne({ role: "admin" }, { projection: { _id: 1 } })) {
      console.log("An Admin account already exists; no role was changed.");
      return;
    }

    const updateResult = await users.updateOne(
      { _id: createdUser._id, email, role: "customer" },
      { $set: { role: "admin" } }
    );

    if (updateResult.modifiedCount !== 1) {
      throw new SetupError("Unable to assign the Admin role to the new account.");
    }

    console.log("Initial Admin account created successfully.");
  } finally {
    await client.close();
  }
};

setupInitialAdmin().catch((error: unknown) => {
  if (error instanceof Error) {
    const sensitiveValues = [
      process.env.MONGODB_URI,
      process.env.BETTER_AUTH_SECRET,
      process.env.INITIAL_ADMIN_PASSWORD,
    ]
      .filter((value): value is string => Boolean(value))
      .sort((left, right) => right.length - left.length);
    const redactedMessage = sensitiveValues.reduce(
      (message, value) => message.split(value).join("[REDACTED]"),
      error.message
    );

    console.error(`${error.name}: ${redactedMessage}`);
  } else {
    console.error(
      "Initial Admin setup failed. Check database connectivity and Better Auth configuration."
    );
    console.error("Unknown error");
  }
  process.exitCode = 1;
});
