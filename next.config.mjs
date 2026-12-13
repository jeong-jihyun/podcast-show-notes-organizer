/** @type {import('next').NextConfig} */
export default {
  poweredByHeader: false,
  serverExternalPackages: ["pdfkit", "exceljs"],
  outputFileTracingIncludes: { "/api/episodes/[id]/export": ["./assets/fonts/**", "./node_modules/pdfkit/js/data/**"] },
};
