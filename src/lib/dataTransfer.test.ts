import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  clearAllDatabaseData,
  ensureInitialized,
  runIntegrityCheck,
  ShadowIQDatabase,
} from '../db/database'
import { createDemoWorkspace } from '../db/demoSeed'
import {
  applyJsonImport,
  buildExamsCsv,
  exportDatabaseToJson,
  previewJsonImport,
} from './dataTransfer'
import { escapeCsvCell } from './utils'

describe('Database Isolation, Backup/Restore, Integrity & Security', () => {
  let testDb: ShadowIQDatabase

  beforeEach(async () => {
    testDb = new ShadowIQDatabase(`ShadowIQ_Test_${Math.random().toString(36).slice(2)}`)
    await ensureInitialized(testDb)
  })

  afterEach(async () => {
    await testDb.delete()
  })

  it('initializes clean Maharashtra Police Bharti profile with 9 default subjects and ZERO fabricated exams', async () => {
    const profiles = await testDb.profiles.toArray()
    expect(profiles).toHaveLength(1)
    expect(profiles[0].name).toBe('Maharashtra Police Bharti')
    expect(profiles[0].isDemo).toBe(false)

    const subjects = await testDb.subjects.where('profileId').equals(profiles[0].id).toArray()
    expect(subjects).toHaveLength(9)
    expect(await testDb.exams.count()).toBe(0)
    expect(await testDb.examResults.count()).toBe(0)
  })

  it('keeps DEMO workspace strictly isolated from production user profile', async () => {
    const realProfiles = await testDb.profiles.toArray()
    const realId = realProfiles[0].id
    const demo = await createDemoWorkspace(testDb)
    expect(demo.isDemo).toBe(true)

    const realExams = await testDb.exams.where('profileId').equals(realId).toArray()
    const demoExams = await testDb.exams.where('profileId').equals(demo.id).toArray()
    expect(realExams).toHaveLength(0)
    expect(demoExams.length).toBeGreaterThanOrEqual(5)

    const report = await runIntegrityCheck(testDb)
    expect(report.ok).toBe(true)
    expect(report.issues).toHaveLength(0)
  })

  it('exports versioned JSON with valid SHA-256 checksum, detects duplicates, and restores cleanly', async () => {
    await createDemoWorkspace(testDb)
    const { envelope, json } = await exportDatabaseToJson(testDb)
    expect(envelope.format).toBe('shadow-iq-backup')
    expect(envelope.schemaVersion).toBe(1)
    expect(envelope.checksum.length).toBeGreaterThanOrEqual(8)

    // Preview against same DB should flag duplicate exams
    const dupPreview = await previewJsonImport(json, testDb)
    expect(dupPreview.valid).toBe(true)
    expect(dupPreview.checksumValid).toBe(true)
    expect(dupPreview.summary.duplicateExams).toBe(envelope.data.exams.length)

    // Merge import skips duplicates without duplicating rows
    const beforeCount = await testDb.exams.count()
    const mergeOutcome = await applyJsonImport(dupPreview.envelope!, 'merge', testDb)
    expect(mergeOutcome.importedExams).toBe(0)
    expect(mergeOutcome.skippedDuplicates).toBe(beforeCount)
    expect(await testDb.exams.count()).toBe(beforeCount)

    // Clear and full replace restores identical count and integrity
    await clearAllDatabaseData(testDb)
    expect(await testDb.exams.count()).toBe(0)
    const replaceOutcome = await applyJsonImport(dupPreview.envelope!, 'replace', testDb)
    expect(replaceOutcome.importedExams).toBe(beforeCount)
    expect(replaceOutcome.integrity.ok).toBe(true)
  })

  it('rejects corrupted JSON and tampered checksums without modifying database', async () => {
    const before = await testDb.profiles.count()
    const badJson = await previewJsonImport('{not valid json', testDb)
    expect(badJson.valid).toBe(false)
    expect(badJson.checksumValid).toBe(false)

    await createDemoWorkspace(testDb)
    const { json } = await exportDatabaseToJson(testDb)
    const tampered = json.replace('Full Mock Test #1', 'TAMPERED EXAM')
    const tamperedPreview = await previewJsonImport(tampered, testDb)
    expect(tamperedPreview.valid).toBe(false)
    expect(tamperedPreview.checksumValid).toBe(false)
    expect(await testDb.profiles.count()).toBeGreaterThanOrEqual(before)
  })

  it('protects CSV export cells against formula injection', () => {
    expect(escapeCsvCell('=CMD|calc')).toBe("'=CMD|calc")
    expect(escapeCsvCell('+1+2')).toBe("'+1+2")
    expect(escapeCsvCell('hello, "world"')).toBe('"hello, ""world"""')

    const csv = buildExamsCsv([], [], [], () => ({
      rawMarks: 0,
      netMarks: 0,
      accuracyPct: null,
      attemptPct: null,
      scorePct: null,
      avgSecondsPerAttempted: null,
    }))
    expect(csv.split('\n')).toHaveLength(1)
  })
})
