import type { Request, Response } from "express";
import {
  createCollectionArea,
  deleteOrDeactivateCollectionArea,
  getActiveCollectionAreas,
  getAllCollectionAreas,
  getCollectionAreaById,
  setCollectionAreaActiveState,
  updateCollectionArea,
} from "./collection-area.service.js";
import {
  collectionAreaIdSchema,
  collectionAreaListQuerySchema,
} from "./collection-area.validation.js";

export const createCollectionAreaController = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const area = await createCollectionArea(req.body);

    res.status(201).json({
      success: true,
      message: "Collection area created successfully",
      data: area,
    });
  } catch (error) {
    console.error(
      "Create collection area error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Failed to create collection area",
    });
  }
};

export const getAllCollectionAreasController = async (
  req: Request,
  res: Response
): Promise<void> => {
  const parsedQuery = collectionAreaListQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    res.status(400).json({
      success: false,
      message: "Invalid collection area filters",
      errors: parsedQuery.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
    return;
  }

  try {
    const result = await getAllCollectionAreas(parsedQuery.data);

    res.status(200).json({
      success: true,
      message: "Collection areas retrieved successfully",
      data: result.areas,
      pagination: result.pagination,
    });
  } catch (error) {
    console.error(
      "Get collection areas error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Failed to retrieve collection areas",
    });
  }
};

export const getActiveCollectionAreasController = async (
  _req: Request,
  res: Response
): Promise<void> => {
  try {
    const areas = await getActiveCollectionAreas();

    res.status(200).json({
      success: true,
      message: "Active collection areas retrieved successfully",
      data: areas,
    });
  } catch (error) {
    console.error(
      "Get active collection areas error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Failed to retrieve active collection areas",
    });
  }
};

export const getCollectionAreaByIdController = async (
  req: Request,
  res: Response
): Promise<void> => {
  const parsedParams = collectionAreaIdSchema.safeParse(req.params);

  if (!parsedParams.success) {
    res.status(400).json({
      success: false,
      message: "Invalid collection area ID",
    });
    return;
  }

  try {
    const area = await getCollectionAreaById(parsedParams.data.id);

    if (!area) {
      res.status(404).json({
        success: false,
        message: "Collection area not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Collection area retrieved successfully",
      data: area,
    });
  } catch (error) {
    console.error(
      "Get collection area error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Failed to retrieve collection area",
    });
  }
};

export const updateCollectionAreaController = async (
  req: Request,
  res: Response
): Promise<void> => {
  const parsedParams = collectionAreaIdSchema.safeParse(req.params);

  if (!parsedParams.success) {
    res.status(400).json({
      success: false,
      message: "Invalid collection area ID",
    });
    return;
  }

  try {
    const area = await updateCollectionArea(parsedParams.data.id, req.body);

    if (!area) {
      res.status(404).json({
        success: false,
        message: "Collection area not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Collection area updated successfully",
      data: area,
    });
  } catch (error) {
    console.error(
      "Update collection area error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Failed to update collection area",
    });
  }
};

const setCollectionAreaStatusController = async (
  req: Request,
  res: Response,
  isActive: boolean
): Promise<void> => {
  const parsedParams = collectionAreaIdSchema.safeParse(req.params);

  if (!parsedParams.success) {
    res.status(400).json({
      success: false,
      message: "Invalid collection area ID",
    });
    return;
  }

  try {
    const area = await setCollectionAreaActiveState(
      parsedParams.data.id,
      isActive
    );

    if (!area) {
      res.status(404).json({
        success: false,
        message: "Collection area not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: `Collection area ${isActive ? "activated" : "deactivated"} successfully`,
      data: area,
    });
  } catch (error) {
    console.error(
      `${isActive ? "Activate" : "Deactivate"} collection area error:`,
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: `Failed to ${isActive ? "activate" : "deactivate"} collection area`,
    });
  }
};

export const activateCollectionAreaController = (
  req: Request,
  res: Response
): Promise<void> => setCollectionAreaStatusController(req, res, true);

export const deactivateCollectionAreaController = (
  req: Request,
  res: Response
): Promise<void> => setCollectionAreaStatusController(req, res, false);

export const deleteCollectionAreaController = async (
  req: Request,
  res: Response
): Promise<void> => {
  const parsedParams = collectionAreaIdSchema.safeParse(req.params);

  if (!parsedParams.success) {
    res.status(400).json({
      success: false,
      message: "Invalid collection area ID",
    });
    return;
  }

  try {
    const result = await deleteOrDeactivateCollectionArea(
      parsedParams.data.id
    );

    if (!result) {
      res.status(404).json({
        success: false,
        message: "Collection area not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message:
        result.action === "deleted"
          ? "Collection area permanently deleted"
          : "Collection area is referenced by collection requests and was deactivated",
      data: { action: result.action, area: result.area },
    });
  } catch (error) {
    console.error(
      "Delete collection area error:",
      error instanceof Error ? error.name : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Failed to delete collection area",
    });
  }
};
