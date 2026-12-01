import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { site } from "@/lib/site";

export const size = { width: 1200, height: 630 };
export const contentType = "image/jpeg";
export const alt = `${site.name} | ${site.tagline}`;

const NAVY = "#1e2445";
const YELLOW = "#f2e607";

const eyebrow = site.name.toUpperCase();
// Set as two lines so the headline never leaves a one-word orphan.
const headline = [
  "Top-Tier Civil Construction &",
  "Specialty Concrete Services",
];
const markets = "Industrial · Commercial · Institutional · Stormwater";
const footer = `Beaumont, TX · Serving Texas & Louisiana since ${site.founded}`;
const domain = new URL(site.url).host;

/**
 * Turns off the font's GPOS kerning by renaming its `kern` feature tag.
 *
 * The OG renderer (satori) sizes each word without kerning but draws it with
 * kerning, so any word with a kerned pair ("To", "Te") is drawn narrower than
 * its box and leaves a visibly wide gap after it ("Top-Tier  Civil",
 * "Texas  &"). Without kerning, measured and drawn widths agree.
 */
function disableKerning(font: ArrayBuffer) {
  const view = new DataView(font);
  const bytes = new Uint8Array(font);
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  const numTables = view.getUint16(4);
  for (let i = 0; i < numTables; i++) {
    const record = 12 + i * 16;
    if (tag(record) !== "GPOS") continue;
    const start = view.getUint32(record + 8);
    const end = start + view.getUint32(record + 12);
    for (let at = start; at + 4 <= end; at++) {
      if (tag(at) === "kern") bytes.set([0x78], at); // "kern" -> "xern"
    }
  }
  return font;
}

/**
 * Public Sans (the site's display face) as TTF from Google Fonts, subset to
 * the characters on the card. Runs once at build time. If the fetch fails the
 * card still renders in the bundled fallback font rather than breaking the
 * build.
 */
async function loadPublicSans(weight: number, text: string) {
  try {
    const css = await fetch(
      `https://fonts.googleapis.com/css2?family=Public+Sans:wght@${weight}&text=${encodeURIComponent(text)}`,
    ).then((r) => r.text());
    const url = css.match(
      /src: url\((.+?)\) format\('(?:opentype|truetype)'\)/,
    )?.[1];
    if (!url) return null;
    const res = await fetch(url);
    return res.ok ? disableKerning(await res.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

async function dataUri(path: string, mime: string) {
  const file = await readFile(join(process.cwd(), path));
  return `data:${mime};base64,${file.toString("base64")}`;
}

export default async function OpengraphImage() {
  const allText = [eyebrow, ...headline, markets, footer, domain].join("");
  const [mark, photo, bold, semibold] = await Promise.all([
    dataUri("public/brand/tcs-mark.svg", "image/svg+xml"),
    dataUri("public/hero/canal-hero-poster.jpg", "image/jpeg"),
    loadPublicSans(700, allText),
    loadPublicSans(600, allText),
  ]);
  const fonts = [
    bold && { name: "Public Sans", data: bold, weight: 700 as const },
    semibold && { name: "Public Sans", data: semibold, weight: 600 as const },
  ].filter((f) => !!f);

  const card = new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          background: NAVY,
          color: "white",
          fontFamily: fonts.length ? "Public Sans" : undefined,
        }}
      >
        <img
          src={photo}
          alt=""
          width={1200}
          height={630}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: 1200,
            height: 630,
            objectFit: "cover",
            objectPosition: "70% 50%",
          }}
        />
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: 1200,
            height: 630,
            background: `linear-gradient(90deg, rgba(30,36,69,0.97) 0%, rgba(30,36,69,0.93) 46%, rgba(30,36,69,0.62) 76%, rgba(30,36,69,0.38) 100%)`,
          }}
        />

        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: "100%",
            padding: "60px 72px 68px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
            <img src={mark} alt="" width={164} height={136} />
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 10,
              }}
            >
              <div
                style={{
                  fontSize: 30,
                  fontWeight: 700,
                  letterSpacing: "0.14em",
                }}
              >
                {eyebrow}
              </div>
              <div
                style={{
                  fontSize: 21,
                  fontWeight: 600,
                  letterSpacing: "0.04em",
                  color: YELLOW,
                }}
              >
                {markets}
              </div>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontSize: 66,
              fontWeight: 700,
              lineHeight: 1.08,
              letterSpacing: "-0.015em",
            }}
          >
            {headline.map((line) => (
              <div key={line} style={{ display: "flex" }}>
                {line}
              </div>
            ))}
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              fontSize: 23,
              fontWeight: 600,
              color: "#d7dbe4",
            }}
          >
            <span>{footer}</span>
            <span style={{ color: YELLOW }}>{domain}</span>
          </div>
        </div>

        <div
          style={{
            position: "absolute",
            left: 0,
            bottom: 0,
            width: 1200,
            height: 10,
            background: YELLOW,
          }}
        />
      </div>
    ),
    { ...size, fonts },
  );

  // ImageResponse only writes PNG, which is ~900 KB with a photo behind the
  // text. WhatsApp drops link previews over ~300 KB, so re-encode as JPEG
  // (~90 KB, visually identical).
  const jpeg = await sharp(Buffer.from(await card.arrayBuffer()))
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer();
  return new Response(new Uint8Array(jpeg), {
    headers: { "Content-Type": contentType },
  });
}
