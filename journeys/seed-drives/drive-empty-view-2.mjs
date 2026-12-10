// Parts L8 L9 L11 L12 L13 L14 L15 of drive-empty-view.mjs (the same app, stores and fakes): PART=<a,b,...> runs other parts.
process.env.PART = process.env.PART || "L8,L9,L11,L12,L13,L14,L15";
await import("./drive-empty-view.mjs");
