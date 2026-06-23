import { pinyin } from "pinyin-pro";

function getInitialsFromChineseName(name: string): string {
  const normalizedName = name.trim();

  if (!normalizedName) {
    return "USER";
  }

  const initials = pinyin(normalizedName, {
    pattern: "first",
    toneType: "none",
    type: "array"
  })
    .join("")
    .replace(/[^a-zA-Z]/g, "")
    .toUpperCase();

  return initials || normalizedName.replace(/[^a-zA-Z]/g, "").slice(0, 6).toUpperCase() || "USER";
}

function getMonthDay(date = new Date()): string {
  return `${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}`;
}

export function buildMaterialNamePrefix(userName: string, date = new Date()): string {
  return `${getInitialsFromChineseName(userName)}-${getMonthDay(date)}`;
}

export function getNextMaterialName(prefix: string, usedNames: Set<string>): string {
  let index = 1;

  while (usedNames.has(`${prefix}-${String(index).padStart(2, "0")}`)) {
    index += 1;
  }

  const nextName = `${prefix}-${String(index).padStart(2, "0")}`;
  usedNames.add(nextName);
  return nextName;
}

