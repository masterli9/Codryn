import type { Compiler, WebpackPluginInstance } from 'webpack';

// Forge assigns one group name to both renderer and preload compilers. WDS
// routes hot-update messages by compiler name, so each output needs its own.
export class CodrynWebpackCompilerIdentityPlugin implements WebpackPluginInstance {
  private readonly compilers = new Map<string, {
    compiler: Compiler;
    group: string;
    dependencies: string[] | undefined;
  }>();

  apply(compiler: Compiler): void {
    const group = compiler.options.name ?? 'codryn';
    const filename = compiler.options.output.filename;
    if (typeof filename !== 'string') {
      throw new Error('CODRYN_COMPILER_IDENTITY_REQUIRES_STATIC_FILENAME');
    }
    const name = `codryn:${encodeURIComponent(JSON.stringify([
      group, filename, Object.keys(compiler.options.entry).sort()
    ]))}`;
    this.compilers.set(name, {
      compiler,
      group,
      dependencies: compiler.options.dependencies?.slice()
    });
    compiler.options.name = name;

    // Preserve Forge's ordering between groups after expanding each original
    // group dependency to its actual renderer/preload compiler identities.
    // Revisit earlier compilers as well, so forward dependencies remain valid.
    for (const record of this.compilers.values()) {
      if (record.dependencies === undefined) continue;
      record.compiler.options.dependencies = record.dependencies.flatMap((dependency) => {
        const names = [...this.compilers.entries()]
          .filter(([, candidate]) => candidate.group === dependency)
          .map(([identity]) => identity);
        return names.length > 0 ? names : [dependency];
      });
    }
  }
}
