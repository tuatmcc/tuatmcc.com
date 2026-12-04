declare module "*.wasm" {
  const content: WebAssembly.Module;
  export default content;
}

declare module "*.ttf?inline" {
  const content: string;
  export default content;
}
