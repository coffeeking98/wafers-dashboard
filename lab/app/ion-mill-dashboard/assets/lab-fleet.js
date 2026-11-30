const demoPressureLimits = Object.freeze({ normal: 0.6, watch: 1.2, priority: 2 });

function buildDemoModules(fleet) {
  return Array.from({ length: fleet.toolCount * fleet.modulesPerTool }, (_, index) => {
    const toolNumber = Math.floor(index / fleet.modulesPerTool) + 1;
    const moduleNumber = (index % fleet.modulesPerTool) + 1;
    const tool = String(toolNumber).padStart(2, "0");
    const module = "M" + String(moduleNumber).padStart(2, "0");
    const seed = fleet.modulesPerTool * toolNumber + moduleNumber - 1;
    const id = tool + module;
    const record = {
      id,
      tool,
      module,
      status: "normal",
      score: 0.06 + (seed * 7 % 13) / 100,
      pressure: Number((Math.sin(seed * 2.39) * 0.26).toFixed(2)),
      ...fleet.cases[id],
    };

    record.series = record.pressure === null ? [] : demoPressureSeries(record, seed);
    return record;
  });
}

function demoPressureSeries(record, seed) {
  const pressureFault = record.fault === "high-pressure" || record.fault === "low-pressure";
  return Array.from({ length: 97 }, (_, index) => {
    if (index === 96) return record.pressure;
    const fraction = index / 96;
    const noise = Math.sin(index * 1.67 + seed * 0.83) * 0.19
      + Math.sin(index * 2.59 + seed) * 0.12
      + Math.cos(index * 0.40) * 0.05;
    const drift = fraction ** (pressureFault ? 2.45 : 3);
    return noise * (1 - drift) + record.pressure * drift;
  });
}
