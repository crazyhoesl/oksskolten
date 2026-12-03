import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { requireJson } from '../auth.js'
import { parseOrBadRequest } from '../lib/validation.js'
import { upsertSetting } from '../db/settings.js'
import {
  getRelevanceStatus, setUserProfile, generateProfile, resolveAiConfig, scorePendingArticles, RELEVANCE_KEYS,
} from '../relevance/ai.js'
import { clearRankings } from '../relevance/cache.js'

const ProfileBody = z.object({ profile: z.string().max(4000, 'profile is too long') })
const SettingsBody = z.object({
  ai: z.enum(['on', 'off']).optional(),
  language: z.enum(['de', 'en', 'fr', 'ja', 'zh']).optional(),
})

/** Fork: settings and status of the "For you" AI rating. */
export async function relevanceRoutes(api: FastifyInstance): Promise<void> {
  api.get('/api/relevance', async (_request, reply) => {
    reply.send(getRelevanceStatus())
  })

  api.patch('/api/relevance', { preHandler: [requireJson] }, async (request, reply) => {
    const body = parseOrBadRequest(SettingsBody, request.body, reply)
    if (!body) return
    if (body.ai) upsertSetting(RELEVANCE_KEYS.ai, body.ai)
    if (body.language) upsertSetting(RELEVANCE_KEYS.language, body.language)
    clearRankings()
    reply.send(getRelevanceStatus())
  })

  api.post('/api/relevance/profile', { preHandler: [requireJson] }, async (request, reply) => {
    const body = parseOrBadRequest(ProfileBody, request.body, reply)
    if (!body) return
    setUserProfile(body.profile)
    reply.send(getRelevanceStatus())
  })

  api.post('/api/relevance/profile/regenerate', async (_request, reply) => {
    const cfg = resolveAiConfig()
    if (!cfg) {
      reply.status(409).send({ error: 'AI rating is off or no AI provider is configured' })
      return
    }
    const profile = await generateProfile(cfg)
    if (profile == null) {
      reply.status(409).send({ error: 'Not enough reading history yet (open at least 10 articles)' })
      return
    }
    reply.send(getRelevanceStatus())
  })

  api.post('/api/relevance/run', async (_request, reply) => {
    const result = await scorePendingArticles()
    if (result == null) {
      reply.status(409).send({ error: 'AI rating is off or no AI provider is configured' })
      return
    }
    clearRankings()
    reply.send({ ...result, status: getRelevanceStatus() })
  })
}
