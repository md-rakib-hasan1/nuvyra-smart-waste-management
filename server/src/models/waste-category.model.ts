
import mongoose, { Schema } from "mongoose";

interface WasteCategory {
  name: string;
  slug: string;
  description: string;
  pricePerKg: number;
  imageUrl: string;
  isActive: boolean;
}

const wasteCategorySchema = new Schema<WasteCategory>(
  {
    name: {
      type: String,
      required: [true, "Category name is required"],
      trim: true,
      unique: true,
    },

    slug: {
      type: String,
      required: [true, "Category slug is required"],
      trim: true,
      lowercase: true,
      unique: true,
    },

    description: {
      type: String,
      required: [true, "Category description is required"],
      trim: true,
    },

    pricePerKg: {
      type: Number,
      required: [true, "Price per kg is required"],
      min: [0, "Price cannot be negative"],
    },

    imageUrl: {
      type: String,
      required: [true, "Category image is required"],
      trim: true,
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

const WasteCategoryModel = mongoose.model<WasteCategory>(
  "WasteCategory",
  wasteCategorySchema
);

export default WasteCategoryModel;
