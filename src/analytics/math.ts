/**
 * Pure deterministic mathematical utilities for SHADOW IQ.
 * Handles zero denominators, empty sets, negative numbers, and IEEE-754 decimal drift.
 */

export function roundTo(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) return 0
  const factor = 10 ** decimals
  return Math.round((value + Number.EPSILON * Math.sign(value)) * factor) / factor
}

export function safeDivide(numerator: number, denominator: number): number | null {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) {
    return null
  }
  const result = numerator / denominator
  return Number.isFinite(result) ? result : null
}

export function safePercent(numerator: number, denominator: number, decimals = 2): number | null {
  const ratio = safeDivide(numerator, denominator)
  if (ratio === null) return null
  return roundTo(ratio * 100, decimals)
}

export function mean(values: number[]): number | null {
  if (values.length === 0) return null
  const sum = values.reduce((acc, v) => acc + v, 0)
  return roundTo(sum / values.length, 4)
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) return roundTo(sorted[mid], 4)
  return roundTo((sorted[mid - 1] + sorted[mid]) / 2, 4)
}

export function minVal(values: number[]): number | null {
  if (values.length === 0) return null
  return roundTo(Math.min(...values), 4)
}

export function maxVal(values: number[]): number | null {
  if (values.length === 0) return null
  return roundTo(Math.max(...values), 4)
}

/**
 * Standard deviation. Defaults to sample SD (n-1) when n >= 2 unless `population = true`.
 * Returns 0 for single-item arrays and null for empty arrays.
 */
export function standardDeviation(values: number[], population = false): number | null {
  if (values.length === 0) return null
  if (values.length === 1) return 0
  const avg = values.reduce((a, b) => a + b, 0) / values.length
  const squaredDiffSum = values.reduce((acc, v) => acc + (v - avg) ** 2, 0)
  const denom = population ? values.length : values.length - 1
  return roundTo(Math.sqrt(squaredDiffSum / denom), 4)
}

/** Coefficient of variation (%) = (SD / |mean|) * 100 */
export function coefficientOfVariation(values: number[]): number | null {
  if (values.length < 2) return null
  const avg = mean(values)
  const sd = standardDeviation(values, false)
  if (avg === null || sd === null || avg === 0) return null
  return roundTo((sd / Math.abs(avg)) * 100, 2)
}

export function rollingAverage(values: number[], windowSize: number): Array<number | null> {
  if (windowSize <= 0) return values.map(() => null)
  return values.map((_, index) => {
    const start = Math.max(0, index - windowSize + 1)
    const slice = values.slice(start, index + 1)
    return mean(slice)
  })
}

export interface LinearRegressionResult {
  slope: number
  intercept: number
  rSquared: number
  residualStdError: number
  predict: (x: number) => number
}

/** Ordinary Least Squares simple linear regression */
export function linearRegression(points: Array<{ x: number; y: number }>): LinearRegressionResult | null {
  const n = points.length
  if (n < 2) return null

  const sumX = points.reduce((acc, p) => acc + p.x, 0)
  const sumY = points.reduce((acc, p) => acc + p.y, 0)
  const meanX = sumX / n
  const meanY = sumY / n

  let sXX = 0
  let sXY = 0
  let sYY = 0
  for (const p of points) {
    const dx = p.x - meanX
    const dy = p.y - meanY
    sXX += dx * dx
    sXY += dx * dy
    sYY += dy * dy
  }

  if (sXX === 0) return null

  const slope = sXY / sXX
  const intercept = meanY - slope * meanX
  const ssRes = points.reduce((acc, p) => {
    const yHat = slope * p.x + intercept
    return acc + (p.y - yHat) ** 2
  }, 0)

  const rSquared = sYY === 0 ? 1 : Math.max(0, Math.min(1, 1 - ssRes / sYY))
  const residualStdError = n > 2 ? Math.sqrt(ssRes / (n - 2)) : Math.sqrt(ssRes / n)

  return {
    slope: roundTo(slope, 4),
    intercept: roundTo(intercept, 4),
    rSquared: roundTo(rSquared, 4),
    residualStdError: roundTo(residualStdError, 4),
    predict: (x: number) => roundTo(slope * x + intercept, 4),
  }
}

/** Pearson correlation coefficient r in [-1, 1] */
export function pearsonCorrelation(xs: number[], ys: number[]): number | null {
  if (xs.length !== ys.length || xs.length < 3) return null
  const n = xs.length
  const mx = xs.reduce((a, b) => a + b, 0) / n
  const my = ys.reduce((a, b) => a + b, 0) / n
  let num = 0
  let dx2 = 0
  let dy2 = 0
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx
    const dy = ys[i] - my
    num += dx * dy
    dx2 += dx * dx
    dy2 += dy * dy
  }
  const denom = Math.sqrt(dx2 * dy2)
  if (denom === 0) return null
  return roundTo(Math.max(-1, Math.min(1, num / denom)), 4)
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}
