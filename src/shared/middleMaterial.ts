export type MaterialLibraryType = "personal" | "bm";
export const MATERIAL_MENU_ID: Record<MaterialLibraryType, string> = {
  personal: "2822",
  bm: "2821"
};

export interface MaterialFolderOption {
  label: string;
  value: string;
  categoryId: string;
  categoryType: number;
  bmId?: string;
}

const MATERIAL_SYSTEM_MENU = encodeURIComponent("素材管理");

function unwrapApiData<T>(value: unknown): T {
  if (value && typeof value === "object" && Object.prototype.hasOwnProperty.call(value, "data")) {
    return (value as { data: T }).data;
  }

  return value as T;
}

function assertApiSuccess(value: unknown) {
  if (!value || typeof value !== "object" || !Object.prototype.hasOwnProperty.call(value, "code")) {
    return;
  }

  const response = value as { code?: number | string; msg?: string; message?: string };
  const code = Number(response.code);

  if (Number.isFinite(code) && code !== 200) {
    throw new Error(response.msg || response.message || `接口返回异常：${response.code}`);
  }
}

export function buildMaterialAuthHeaders(token: string, libraryType: MaterialLibraryType): HeadersInit {
  const normalizedToken = token.trim();

  return {
    authorization: normalizedToken,
    "system-menu": MATERIAL_SYSTEM_MENU,
    "system-menu-id": MATERIAL_MENU_ID[libraryType]
  };
}

function normalizeApiBaseUrl(apiBaseUrl: string): string {
  return apiBaseUrl.trim().replace(/\/+$/, "");
}

function getCategoryName(category: Record<string, unknown>): string {
  return String(category.name || category.categoryName || category.id || "未命名文件夹");
}

function getChildren(category: Record<string, unknown>): unknown[] {
  const children = category.childCategory || category.children || category.childList || category.list;

  return Array.isArray(children) ? children : [];
}

function normalizeList(value: unknown): unknown[] {
  if (Array.isArray(value)) {
    return value;
  }

  if (!value || typeof value !== "object") {
    return [];
  }

  const record = value as Record<string, unknown>;
  const list = record.records || record.rows || record.list || record.items || record.children || record.childCategory;

  return Array.isArray(list) ? list : [];
}

function flattenPersonalCategories(categories: unknown[], level = 0): MaterialFolderOption[] {
  return categories.flatMap((category) => {
    if (!category || typeof category !== "object") {
      return [];
    }

    const record = category as Record<string, unknown>;
    const categoryId = String(record.id || "");

    if (!categoryId || categoryId === "0") {
      return flattenPersonalCategories(getChildren(record), level);
    }

    const option: MaterialFolderOption = {
      label: `${"　".repeat(level)}${getCategoryName(record)}`,
      value: `personal:${categoryId}`,
      categoryId,
      categoryType: 0
    };

    return [option, ...flattenPersonalCategories(getChildren(record), level + 1)];
  });
}

function flattenBmCategories(categories: unknown[], bmId: string, bmName: string, level = 0): MaterialFolderOption[] {
  return categories.flatMap((category) => {
    if (!category || typeof category !== "object") {
      return [];
    }

    const record = category as Record<string, unknown>;
    const categoryId = String(record.id || "");

    if (!categoryId || categoryId === "0") {
      return flattenBmCategories(getChildren(record), bmId, bmName, level);
    }

    const option: MaterialFolderOption = {
      label: `${bmName} / ${"　".repeat(level)}${getCategoryName(record)}`,
      value: `bm:${bmId}:${categoryId}`,
      categoryId,
      categoryType: 1,
      bmId
    };

    return [option, ...flattenBmCategories(getChildren(record), bmId, bmName, level + 1)];
  });
}

export async function fetchMaterialFolderOptions(
  apiBaseUrl: string,
  token: string,
  libraryType: MaterialLibraryType
): Promise<MaterialFolderOption[]> {
  const endpoint =
    libraryType === "personal"
      ? "/smart-media-hub/category/list"
      : "/smart-media-hub/category/bm_list";
  const response = await fetch(`${normalizeApiBaseUrl(apiBaseUrl)}${endpoint}`, {
    headers: buildMaterialAuthHeaders(token, libraryType)
  });

  if (!response.ok) {
    throw new Error(`获取素材文件夹失败：${response.status}`);
  }

  const responseJson = await response.json();
  assertApiSuccess(responseJson);
  const data = normalizeList(unwrapApiData<unknown>(responseJson));

  if (libraryType === "personal") {
    return flattenPersonalCategories(data);
  }

  return data.flatMap((bm) => {
    if (!bm || typeof bm !== "object") {
      return [];
    }

    const record = bm as Record<string, unknown>;
    const bmId = String(record.bmId || "");
    const bmName = String(record.bmName || record.bmId || "BM");

    if (!bmId) {
      return [];
    }

    return flattenBmCategories(getChildren(record), bmId, bmName);
  });
}
