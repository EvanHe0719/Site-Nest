// A GUI process may outlive the terminal/portable launcher that owns its pipes.
// Handle broken output pipes locally; unrelated errors must still surface.
const installed = new WeakSet();

function guardOutputStream(stream) {
  if (!stream || installed.has(stream)) return;
  installed.add(stream);
  let disconnected = false;
  const brokenPipe = (error) => error?.code === "EPIPE";
  stream.on("error", (error) => {
    if (!brokenPipe(error)) throw error;
    disconnected = true;
  });
  const write = stream.write;
  stream.write = function (...args) {
    if (!disconnected) {
      try {
        return write.apply(this, args);
      } catch (error) {
        if (!brokenPipe(error)) throw error;
        disconnected = true;
      }
    }
    const callback = args[args.length - 1];
    if (typeof callback === "function") queueMicrotask(() => callback());
    return true;
  };
}

function installStdioGuards() {
  guardOutputStream(process.stdout);
  guardOutputStream(process.stderr);
}

module.exports = { guardOutputStream, installStdioGuards };
