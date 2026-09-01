declare module "heic-convert" {
  interface ConvertOptions {
    buffer: Buffer | Uint8Array;
    format: "JPEG" | "PNG";
    /** JPEG only, 0..1 */
    quality?: number;
  }

  function convert(options: ConvertOptions): Promise<Buffer>;

  export = convert;
}
