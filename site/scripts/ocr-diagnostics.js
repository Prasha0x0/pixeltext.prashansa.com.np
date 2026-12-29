// Emscripten sends Tesseract's routine diagnostics to stderr.
{
  const reportError = console.error.bind(console);
  const resolution = /^Estimating resolution as \d+\s*$/;
  const legacyModelParameter = /^Warning: Parameter not found: (classify_misfit_junk_penalty|merge_fragments_in_matrix)\s*$/;
  console.error = (...args) => {
    const [message] = args;
    if (args.length === 1 && typeof message === "string" && resolution.test(message)) {
      console.debug(message);
    } else if (args.length === 1 && typeof message === "string" && legacyModelParameter.test(message)) {
      console.warn(message);
    } else {
      reportError(...args);
    }
  };
}
