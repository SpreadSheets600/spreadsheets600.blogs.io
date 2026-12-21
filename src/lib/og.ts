import path from "node:path";
import sharp from "sharp";

interface OGOptions {
  title: string;
  type: "Blog" | "Link" | "Prompt" | "Home";
  tags?: string[];
}

const W = 1200;
const H = 630;
const PAD = 80;

// Share images are prerendered at build time from the project root, so these resolve from there.
// sharp/pango cannot load .woff, hence the TTF copies of the site's Poppins.
const BOLD = path.resolve("src/assets/fonts/Poppins-Bold.ttf");
const MEDIUM = path.resolve("src/assets/fonts/Poppins-Medium.ttf");
const AVATAR = path.resolve("public/soham-avatar.png");

const LABEL: Record<OGOptions["type"], string> = {
  Blog: "Blog post",
  Link: "Link",
  Prompt: "Prompt",
  Home: "Notes, links and prompts",
};

const escapeMarkup = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const text = (value: string, fontfile: string, size: number, alpha: number, width: number) =>
  sharp({
    text: {
      text: `<span foreground="#ffffff" fgalpha="${alpha}%">${escapeMarkup(value)}</span>`,
      // The Medium file registers as its own family, so it is named as one (trailing comma ends the family list).
      font: fontfile === BOLD ? `Poppins Bold ${size}` : `Poppins Medium, ${size}`,
      fontfile,
      width,
      wrap: "word",
      rgba: true,
      spacing: Math.round(size * 0.15),
    },
  })
    .png()
    .toBuffer({ resolveWithObject: true });

// Blog mark: a selected spreadsheet cell with its fill handle, over a faint grid.
const background = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <rect width="${W}" height="${H}" fill="#0a0a0a"/>
  <g stroke="#fff" stroke-opacity=".045" stroke-width="1.5">
    ${Array.from({ length: 9 }, (_, i) => `<path d="M${(i + 1) * 120} 0v${H}"/>`).join("")}
    ${Array.from({ length: 4 }, (_, i) => `<path d="M0 ${(i + 1) * 126}h${W}"/>`).join("")}
  </g>
  <rect x="24" y="24" width="${W - 48}" height="${H - 48}" rx="28" fill="none" stroke="#fff" stroke-opacity=".1" stroke-width="2"/>
  <g transform="translate(${PAD} ${PAD}) scale(0.75)">
    <rect width="64" height="64" rx="14" fill="#0a0a0a" stroke="#fff" stroke-opacity=".15" stroke-width="2"/>
    <rect x="12.5" y="20.5" width="39" height="23" fill="#fff" fill-opacity=".08" stroke="#fff" stroke-width="4"/>
    <rect x="46" y="38" width="11" height="11" rx="1.5" fill="#fff" stroke="#0a0a0a" stroke-width="2.5"/>
  </g>
</svg>`;

export async function renderOGImage({ title, type, tags = [] }: OGOptions): Promise<Buffer> {
  const titleWidth = W - PAD * 2 - 140;

  // Shrink long titles until they fit in about three lines.
  let titleImage = await text(title, BOLD, 64, 100, titleWidth);
  for (const size of [56, 48, 42]) {
    if (titleImage.info.height <= 260) break;
    titleImage = await text(title, BOLD, size, 100, titleWidth);
  }

  // Text layers render one at a time: registering font files from parallel renders races and falls back to a system font.
  const label = await text(`SpreadSheets600  ·  ${LABEL[type]}`, MEDIUM, 22, 60, 800);
  const footer = await text(tags.length ? tags.slice(0, 4).map((tag) => `#${tag}`).join("   ") : "blogs.spreadsheets600.xyz", MEDIUM, 22, 45, 900);
  const subtitle = type === "Home" ? await text("Writing about Linux, code, games and anime.", MEDIUM, 30, 65, 960) : null;
  const avatar = await sharp(AVATAR)
    .resize(112, 112, { kernel: "nearest" })
    .composite([{ input: Buffer.from('<svg width="112" height="112"><rect width="112" height="112" rx="22"/></svg>'), blend: "dest-in" }])
    .png()
    .toBuffer();

  return sharp(Buffer.from(background))
    .composite([
      { input: label.data, left: PAD + 68, top: PAD + 24 - Math.round(label.info.height / 2) },
      { input: avatar, left: W - PAD - 112, top: PAD - 8 },
      { input: titleImage.data, left: PAD, top: Math.round((H - titleImage.info.height) / 2) + (subtitle ? -30 : 10) },
      ...(subtitle ? [{ input: subtitle.data, left: PAD, top: 350 }] : []),
      { input: footer.data, left: PAD, top: H - PAD - footer.info.height + 6 },
    ])
    .png()
    .toBuffer();
}
