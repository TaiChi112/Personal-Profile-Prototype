import { source } from "../../app/lib/source";

const params = await source.generateParams();
if (params.length > 0) {
  const page = source.getPage(params[0].slug, params[0].lang);
  const pageWithPath = page as { absolutePath?: string; file?: unknown } | undefined;
  console.log("page.file:", pageWithPath?.file);
  console.log("page.absolutePath:", pageWithPath?.absolutePath);
}
