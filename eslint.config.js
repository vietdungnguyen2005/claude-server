import config from "@echristian/eslint-config"

export default [
  { ignores: ["bin/**", "test-reuse/**", "dist/**"] },
  ...config({
    prettier: {
      plugins: ["prettier-plugin-packagejson"],
    },
  }),
]
