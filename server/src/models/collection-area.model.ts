import mongoose, { Schema } from "mongoose";

interface CollectionArea {
  name: string;
  description: string;
  isActive: boolean;
}

const collectionAreaSchema = new Schema<CollectionArea>(
  {
    name: {
      type: String,
      required: [true, "Collection area name is required"],
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

const CollectionAreaModel = mongoose.model<CollectionArea>(
  "CollectionArea",
  collectionAreaSchema
);

export default CollectionAreaModel;
