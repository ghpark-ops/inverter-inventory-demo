import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";

const docs = new URL("./docs/", import.meta.url);
const index = new URL("index.html", docs);
const html = await readFile(index, "utf8");
const script = html.match(/<script type="module"[^>]*src="(\.\/assets\/[^"]+)"[^>]*><\/script>/);
const style = html.match(/<link rel="stylesheet"[^>]*href="(\.\/assets\/[^"]+)"[^>]*>/);
if (!script || !style) throw Error("Vite 출력에서 스크립트 또는 스타일을 찾지 못했습니다.");
const [javascript, css] = await Promise.all([
  readFile(new URL(script[1], docs), "utf8"),
  readFile(new URL(style[1], docs), "utf8"),
]);
const policy = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; font-src data:; img-src data: blob:; base-uri \'none\'; form-action \'none\'">';
const standalone = html.replace("<head>", "<head>\n    " + policy)
  .replace(script[0], () => '<script type="module">' + javascript.replace(/<\/script/gi, "<\\/script") + "</script>")
  .replace(style[0], () => "<style>" + css.replace(/<\/style/gi, "<\\/style") + "</style>");
await writeFile(index, standalone);
await writeFile(new URL(".nojekyll", docs), "");
await rm(new URL("assets/", docs), { recursive: true });
const licenses = new URL("licenses/", docs);
await mkdir(licenses, { recursive: true });
await Promise.all([
  copyFile(new URL("./src/fonts/IBM-Plex-OFL.txt", import.meta.url), new URL("IBM-Plex-OFL.txt", licenses)),
  ...["react", "react-dom", "lucide-react"].map((name) =>
    copyFile(new URL(`./node_modules/${name}/LICENSE`, import.meta.url), new URL(name + ".txt", licenses))),
]);
