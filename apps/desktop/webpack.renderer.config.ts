import type { Configuration } from 'webpack';
import rules from './webpack.rules.js';
import { CodrynWebpackCompilerIdentityPlugin } from './webpack.compiler-identity-plugin.js';

const config: Configuration = {
  target: 'web',
  plugins: [new CodrynWebpackCompilerIdentityPlugin()],
  devtool: process.env.NODE_ENV === 'development' ? 'source-map' : false,
  module: {
    rules: [
      ...rules,
      { test: /\.css$/, type: 'asset/source' },
      { test: /\.woff2$/,type:'asset/resource' }
    ]
  },
  resolve: {
    extensions: ['.js', '.ts', '.tsx', '.json'],
    extensionAlias: { '.js': ['.js', '.ts', '.tsx'] }
  }
};

export default config;
