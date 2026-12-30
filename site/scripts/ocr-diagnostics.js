// Emscripten sends Tesseract's routine diagnostics to stderr.
{
  const reportError = console.error.bind(console);
  const resolution = /^Estimating resolution as \d+\s*$/;
  // These options occur in the shipped language packs. The LSTM-only core
  // reports them while loading the pack and continues with recognition.
  const legacyOptions = new Set([
    "classify_misfit_junk_penalty", "merge_fragments_in_matrix",
    "language_model_ngram_on", "segsearch_max_char_wh_ratio",
    "language_model_ngram_space_delimited_language", "language_model_ngram_scale_factor",
    "language_model_use_sigmoidal_certainty", "language_model_ngram_nonmatch_score",
    "classify_integer_matcher_multiplier", "assume_fixed_pitch_char_segment",
    "chop_enable", "allow_blob_division"
  ]);
  const missingOption = /^Warning: Parameter not found: (\w+)\s*$/;
  console.error = (...args) => {
    const [message] = args;
    if (args.length === 1 && typeof message === "string" && resolution.test(message)) {
      console.debug(message);
    } else if (args.length === 1 && typeof message === "string" && legacyOptions.has(missingOption.exec(message)?.[1])) {
      console.warn(message);
    } else {
      reportError(...args);
    }
  };
}
