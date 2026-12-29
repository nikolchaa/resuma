import { describe, expect, it } from "vitest";
import type { SystemInfo } from "@/contexts/SystemContext";
import { getRuntimes } from "./resolveRuntime";
import { selectRecommendedRuntime } from "./selectRecommendedRuntime";

const gpu = (over: Partial<SystemInfo["gpu"]> = {}): SystemInfo["gpu"] => ({
  manufacturer: "Unknown",
  model: "Unknown",
  vramMb: 0,
  sharedMemoryMb: 0,
  kind: "integrated",
  supportsCuda: false,
  supportsVulkan: false,
  supportsHip: false,
  supportsMetal: false,
  ...over,
});

const system = (family: string, arch: string, gpus: SystemInfo["gpu"][] = [], name = family): SystemInfo => ({
  cpu: { manufacturer: "x", model: "x", maxFrequency: 3000, threads: 8 },
  gpus,
  gpu: gpus[0] ?? gpu({ kind: "unknown" }),
  ram: { sizeMb: 16384 },
  os: { name, version: "1", family, arch },
});

const offered = (s: SystemInfo) =>
  getRuntimes(s)
    .filter((r) => r.status === "confirmed")
    .map((r) => r.runtime.name);

describe("runtimes per platform and CPU architecture", () => {
  it("offers ARM builds on ARM computers, and recommends the CPU build there", () => {
    const adreno = gpu({ manufacturer: "Qualcomm", model: "Qualcomm(R) Adreno(TM) X1-85 GPU", supportsVulkan: true, sharedMemoryMb: 8192 });
    const snapdragon = system("windows", "arm64", [adreno]);
    expect(offered(snapdragon)).toEqual(["llama-cpu-win-arm64", "llama-vulkan-win-arm64", "llama-opencl-win-arm64"]);
    // The GPU builds for ARM are offered, but only the CPU build has run on ARM so far.
    expect(selectRecommendedRuntime(getRuntimes(snapdragon))?.name).toBe("llama-cpu-win-arm64");
    expect(selectRecommendedRuntime(getRuntimes(system("macos", "arm64")))?.name).toBe("llama-metal");
    expect(offered(system("linux", "arm64"))).toEqual(["llama-cpu-linux-arm64"]);
  });

  it("never offers an x64 build to an ARM computer, or the other way round", () => {
    expect(offered(system("windows", "arm64"))).not.toContain("llama-cpu-win");
    expect(offered(system("windows", "x64"))).toEqual(["llama-cpu-win"]);
    expect(offered(system("linux", "x64"))).toEqual(["llama-cpu-linux"]);
  });

  it("gives Intel Macs the x64 CPU build and Apple silicon the Metal build", () => {
    expect(offered(system("macos", "x64"))).toEqual(["llama-cpu-mac-x64"]);
    expect(offered(system("macos", "arm64"))).toEqual(["llama-metal"]);
  });

  it("offers every Linux distribution the Linux builds, whatever its name", () => {
    for (const name of ["Fedora Linux", "openSUSE Tumbleweed", "Pop!_OS", "NixOS", "EndeavourOS", "SteamOS"]) {
      expect(offered(system("linux", "x64", [], name))).toEqual(["llama-cpu-linux"]);
    }
  });

  it("goes by platform alone while the architecture is unknown", () => {
    expect(offered(system("windows", ""))).toEqual(["llama-cpu-win", "llama-cpu-win-arm64"]);
  });
});
