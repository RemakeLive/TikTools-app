// Cargo compiles these integration targets separately. Keep in-source
// tests, build scripts, shared modules and all crate manifests in the hash.
export function standaloneRustTest(path) {
  return /^crates\/[^/]+\/tests\/.+\.rs$/.test(path);
}
