declare namespace opensslWASM {
  interface OpenSSLModule {
    callMain(args: string[]): number;
    ccall(
      name: string,
      returnType: string | null,
      argTypes: string[],
      args: unknown[],
    ): unknown;
    FS: {
      analyzePath(path: string): { exists: boolean };
      stat(path: string): { size: number };
      mkdirTree(path: string, mode?: number): void;
      writeFile(path: string, data: string | Uint8Array): void;
      readFile(
        path: string,
        options?: { encoding?: "utf8" | "binary" },
      ): string | Uint8Array;
      [key: string]: unknown;
    };
    TTY: Record<string, unknown>;
    print?(text: string): void;
    printErr?(text: string): void;
    [key: string]: unknown;
  }

  interface OpenSSLModuleOptions extends Partial<OpenSSLModule> {
    locateFile?(path: string, prefix: string): string;
  }
}

declare function opensslWASM(
  module?: opensslWASM.OpenSSLModuleOptions,
): Promise<opensslWASM.OpenSSLModule>;

export = opensslWASM;
