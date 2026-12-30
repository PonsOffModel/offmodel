// Turns a picked, dropped or pasted file into something small enough to send.
export const MAX_FILES = 3;
/** Characters of file data per request; the host refuses bodies over 4.5 MB. */
export const BUDGET = 3_600_000;
const MAX_TEXT = 60_000;
const MAX_PDF = 2_500_000;
const TEXTY = /\.(txt|md|csv|tsv|json|ya?ml|toml|xml|html?|css|scss|jsx?|mjs|cjs|tsx?|vue|svelte|py|rb|go|rs|java|kt|swift|c|cc|cpp|h|hpp|cs|php|sql|sh|zsh|bat|ps1|ini|cfg|conf|log|diff|patch|sol|lua|r|tex)$/i;

const dataUrl = (blob) => new Promise((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result));
  r.onerror = () => no(new Error("That file could not be read."));
  r.readAsDataURL(blob);
});

export async function readFile(file) {
  const name = (file.name || "pasted image").slice(0, 80);
  if (file.type.startsWith("image/") && file.type !== "image/svg+xml") {
    let bmp;
    try { bmp = await createImageBitmap(file); } catch { throw new Error(`${name} is not a picture this browser can open.`); }
    const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(bmp.width * k));
    c.height = Math.max(1, Math.round(bmp.height * k));
    const x = c.getContext("2d");
    x.fillStyle = "#fff";
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    const url = c.toDataURL("image/jpeg", 0.82);
    return { kind: "image", name, type: "image/jpeg", data: url.slice(url.indexOf(",") + 1), thumb: c };
  }
  if (file.type === "application/pdf" || /\.pdf$/i.test(name)) {
    if (file.size > MAX_PDF) throw new Error(`${name} is over 2.5 MB. Try a shorter PDF.`);
    const url = await dataUrl(file);
    return { kind: "pdf", name, type: "application/pdf", data: url.slice(url.indexOf(",") + 1) };
  }
  if (file.type.startsWith("text/") || file.type === "image/svg+xml" || TEXTY.test(name) || /json|javascript|xml/.test(file.type)) {
    const text = await file.slice(0, MAX_TEXT * 4).text();
    if (text.includes("\u0000")) throw new Error(`${name} is not plain text.`);
    if (!text.trim()) throw new Error(`${name} is empty.`);
    const cut = text.length > MAX_TEXT || file.size > MAX_TEXT * 4;
    return { kind: "text", name, type: "text/plain", data: text.slice(0, MAX_TEXT), cut };
  }
  throw new Error(`He cannot digest ${name}. Pictures, PDFs and text files work.`);
}
