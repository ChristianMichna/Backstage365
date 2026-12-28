// The folder of the tool a file belongs to. ESLint, Stylelint, TypeScript and Vitest find their settings only from there.
export const toolFolder = (file) => /^(?:.*[\\/])?tools[\\/][^\\/]+(?=[\\/])/.exec(file)?.[0];
