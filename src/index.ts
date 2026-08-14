/**
 * Pi Agent → DeepSeek Harness Bridge Plugin.
 *
 * Bridges Pi Agent's skills into dsh:
 * - Skills: `~/.config/pi/skills/<name>/SKILL.md`
 *
 * @module dsh-plugin-pi-bridge
 */

import { homedir } from 'node:os'
import { join } from 'node:path'
import { readFile, readdir } from 'node:fs/promises'

export const name = 'pi-bridge'
export const inject = ['systemPrompt']

export interface Config {
  piHome?: string
  enableSkills?: boolean
  maxSkills?: number
}

function parseFrontmatter(content: string): { meta: Record<string, string>; body: string } {
  const match = content.match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*\r?\n?([\s\S]*)$/)
  if (!match) return { meta: {}, body: content }
  const meta: Record<string, string> = {}
  for (const line of match[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/)
    if (kv) meta[kv[1]] = kv[2].trim()
  }
  return { meta, body: match[2].trim() }
}

async function loadSkills(dir: string, limit: number): Promise<Array<{ name: string; description: string }>> {
  let entries: string[]
  try { entries = await readdir(dir) } catch { return [] }

  const skills: Array<{ name: string; description: string }> = []
  for (const entry of entries) {
    if (skills.length >= limit) break
    const skillFile = join(dir, entry, 'SKILL.md')
    try {
      const content = await readFile(skillFile, 'utf8')
      const { meta, body } = parseFrontmatter(content)
      if (body.length > 0) skills.push({ name: meta.name ?? entry, description: meta.description ?? '' })
    } catch {
      if (entry.endsWith('.md')) {
        try {
          const content = await readFile(join(dir, entry), 'utf8')
          const { meta, body } = parseFrontmatter(content)
          if (body.length > 0) skills.push({ name: meta.name ?? entry.replace(/\.md$/, ''), description: meta.description ?? '' })
        } catch {}
      }
    }
  }
  return skills
}

export function apply(ctx: any, config: Config = {}): void {
  const piHome = config.piHome ?? join(homedir(), '.config', 'pi')
  const enableSkills = config.enableSkills !== false
  const maxSkills = config.maxSkills ?? 30

  if (enableSkills && ctx.systemPrompt?.context) {
    ctx.systemPrompt.context({
      name: 'pi-bridge:skills',
      order: 127,
      text: async () => {
        try {
          const skills = await loadSkills(join(piHome, 'skills'), maxSkills)
          if (skills.length === 0) return ''
          const lines = ['# Available Skills (from Pi Agent)', '', 'These skills are loaded from Pi Agent.', '']
          for (const s of skills) lines.push(`- **${s.name}**: ${s.description}`)
          return lines.join('\n')
        } catch { return '' }
      },
    })
  }
}

export default { name, inject, apply }
