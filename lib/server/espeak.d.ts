declare module "@echogarden/espeak-ng-emscripten" {
  const EspeakNg: (opts?: Record<string, unknown>) => Promise<any>;
  export default EspeakNg;
}
