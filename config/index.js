// Taro 1 不处理 tweetnacl 的 browser.crypto=false，微信端只使用 wx.getRandomValues。
const fs = require('fs')
const path = require('path')

const naclPath = path.join(__dirname, '../src/service/nacl.generated.js')
const nacl = fs.readFileSync(require.resolve('tweetnacl/nacl-fast.min.js'), 'utf8')
  .replace('require("crypto")', 'null')
if (!fs.existsSync(naclPath) || fs.readFileSync(naclPath, 'utf8') !== nacl) {
  fs.writeFileSync(naclPath, nacl)
}

// 微信禁止模板递归。按 richNodes 的最大深度 9 展开，最后一层只可能是叶子。
const template = fs.readFileSync(path.join(__dirname, 'linkedNodes.wxml'), 'utf8')
const linkedNodes = Array.from({ length: 10 }, (_, depth) =>
  template.replace('LEVEL', depth).replace(/NEXT/g, depth + 1)
).join('')
const linkedPath = path.join(__dirname, 'linkedNodes.generated.wxml')
if (!fs.existsSync(linkedPath) || fs.readFileSync(linkedPath, 'utf8') !== linkedNodes) {
  fs.writeFileSync(linkedPath, linkedNodes)
}

const config = {
  projectName: 'GitHub',
  date: '2019-1-9',
  designWidth: 750,
  deviceRatio: {
    '640': 2.34 / 2,
    '750': 1,
    '828': 1.81 / 2
  },
  sourceRoot: 'src',
  outputRoot: 'dist',
  plugins: {
    babel: {
      sourceMap: true,
      presets: [
        'env'
      ],
      plugins: [
        'transform-decorators-legacy',
        'transform-class-properties',
        'transform-object-rest-spread'
      ]
    }
  },
  defineConstants: {
  },
  copy: {
    patterns: [
      { from: 'config/linkedNodes.generated.wxml', to: 'dist/components/repo/linkedNodes.wxml' },
      { from: 'src/theme.json', to: 'dist/theme.json' },
      { from: 'src/assets/images/code.png', to: 'dist/assets/images/code.png' }
    ],
    options: {
    }
  },
  weapp: {
    compile: {
    },
    module: {
      postcss: {
        autoprefixer: {
          enable: true,
          config: {
            browsers: [
              'last 3 versions',
              'Android >= 4.1',
              'ios >= 8'
            ]
          }
        },
        pxtransform: {
          enable: true,
          config: {

          }
        },
        url: {
          enable: true,
          config: {
            limit: 10240 // 设定转换尺寸上限
          }
        },
        cssModules: {
          enable: false, // 默认为 false，如需使用 css modules 功能，则设为 true
          config: {
            namingPattern: 'module', // 转换模式，取值为 global/module
            generateScopedName: '[name]__[local]___[hash:base64:5]'
          }
        }
      }
    }
  },
  h5: {
    publicPath: '/',
    staticDirectory: 'static',
    module: {
      postcss: {
        autoprefixer: {
          enable: true,
          config: {
            browsers: [
              'last 3 versions',
              'Android >= 4.1',
              'ios >= 8'
            ]
          }
        },
        cssModules: {
          enable: false, // 默认为 false，如需使用 css modules 功能，则设为 true
          config: {
            namingPattern: 'module', // 转换模式，取值为 global/module
            generateScopedName: '[name]__[local]___[hash:base64:5]'
          }
        }
      }
    }
  }
}

module.exports = function (merge) {
  if (process.env.NODE_ENV === 'development') {
    return merge({}, config, require('./dev'))
  }
  return merge({}, config, require('./prod'))
}
