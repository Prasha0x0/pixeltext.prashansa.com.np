export function sample(kind: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 440;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fffaf0";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#29241b";
  ctx.font = "48px Georgia, serif";
  const lines = kind === "receipt" ? ["TEA COUNTER", "Milk tea        40", "Ginger tea      50", "Total           90"] :
    kind === "quote" ? ["Reading note", "A pencil rests in the fold.", "The next page is still blank."] :
    ["A page in the window", "Morning light falls across the desk.", "Letters cast no shadow on the paper."];
  lines.forEach((line,i)=>ctx.fillText(line,54,82+i*84));
  return canvas.toDataURL("image/png");
}
