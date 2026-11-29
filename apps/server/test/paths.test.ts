import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { openCommand, userDataDir } from "../src/paths.ts";

describe("userDataDir", () => {
  it("follows each OS's convention", () => {
    expect(
      userDataDir("win32", { APPDATA: "C:\\Users\\a\\AppData\\Roaming" }, "C:\\Users\\a"),
    ).toBe(join("C:\\Users\\a\\AppData\\Roaming", "llm-roleplay-simulator"));
    expect(userDataDir("darwin", {}, "/Users/a")).toBe(
      join("/Users/a", "Library", "Application Support", "llm-roleplay-simulator"),
    );
    expect(userDataDir("linux", {}, "/home/a")).toBe(
      join("/home/a", ".local", "share", "llm-roleplay-simulator"),
    );
    expect(userDataDir("linux", { XDG_DATA_HOME: "/data" }, "/home/a")).toBe(
      join("/data", "llm-roleplay-simulator"),
    );
  });
});

describe("openCommand", () => {
  it("uses the native opener", () => {
    expect(openCommand("win32", "http://x")).toEqual(["cmd", ["/c", "start", "", "http://x"]]);
    expect(openCommand("darwin", "http://x")).toEqual(["open", ["http://x"]]);
    expect(openCommand("linux", "http://x")).toEqual(["xdg-open", ["http://x"]]);
  });
});
