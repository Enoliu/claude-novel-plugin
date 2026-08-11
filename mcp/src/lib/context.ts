/** Project context for tool execution (Claude Code MCP). */

export type ToolContext = {
  /** Absolute path to the user's project / working directory */
  directory: string
}

/** Resolve the novel project directory (cwd of the Claude Code session). */
export function getProjectDir(): string {
  return process.cwd()
}

export function createContext(): ToolContext {
  return { directory: getProjectDir() }
}
