export interface MiddleAuthSession {
  apiBaseUrl: string;
  token: string;
  loginName: string;
  employeeName?: string;
  userId?: string;
  loggedInAt: string;
}

export interface MiddleLoginCredentials {
  apiBaseUrl: string;
  loginName: string;
  password: string;
}

interface MiddleUserInfoResponse {
  user?: {
    id?: string;
    employeeName?: string;
    loginName?: string;
  };
}

const MATERIAL_SYSTEM_MENU = encodeURIComponent("素材管理");

export function normalizeApiBaseUrl(apiBaseUrl: string): string {
  return apiBaseUrl.trim().replace(/\/+$/, "");
}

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

function buildAuthHeaders(token: string): HeadersInit {
  const normalizedToken = token.trim();

  return {
    authorization: normalizedToken,
    "system-menu": MATERIAL_SYSTEM_MENU
  };
}

export async function loginToMiddlePlatform(credentials: MiddleLoginCredentials): Promise<MiddleAuthSession> {
  const apiBaseUrl = normalizeApiBaseUrl(credentials.apiBaseUrl);
  const response = await fetch(`${apiBaseUrl}/system/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      loginName: credentials.loginName.trim(),
      password: credentials.password
    })
  });

  if (!response.ok) {
    throw new Error(`登录失败：${response.status}`);
  }

  const loginJson = await response.json();
  assertApiSuccess(loginJson);
  const token = unwrapApiData<string>(loginJson);

  if (!token || typeof token !== "string") {
    throw new Error("登录接口没有返回有效 token");
  }

  const session: MiddleAuthSession = {
    apiBaseUrl,
    token,
    loginName: credentials.loginName.trim(),
    loggedInAt: new Date().toISOString()
  };

  const userInfo = await getMiddleUserInfo(apiBaseUrl, token);

  return {
    ...session,
    employeeName: userInfo.user?.employeeName,
    loginName: userInfo.user?.loginName || session.loginName,
    userId: userInfo.user?.id
  };
}

export async function getMiddleUserInfo(apiBaseUrl: string, token: string): Promise<MiddleUserInfoResponse> {
  const response = await fetch(`${normalizeApiBaseUrl(apiBaseUrl)}/system/employee/getInfo`, {
    headers: buildAuthHeaders(token)
  });

  if (!response.ok) {
    throw new Error(`获取用户信息失败：${response.status}`);
  }

  const userInfoJson = await response.json();
  assertApiSuccess(userInfoJson);
  return unwrapApiData<MiddleUserInfoResponse>(userInfoJson);
}
