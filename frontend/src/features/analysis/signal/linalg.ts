/** Small dense linear algebra for 3×3 symmetric matrices (row-major number[][]). */

export type Matrix = number[][]

export function matMul(a: Matrix, b: Matrix): Matrix {
  const n = a.length
  const m = b[0].length
  const k = b.length
  const out: Matrix = Array.from({ length: n }, () => new Array<number>(m).fill(0))
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      let s = 0
      for (let p = 0; p < k; p++) s += a[i][p] * b[p][j]
      out[i][j] = s
    }
  }
  return out
}

export function transpose(a: Matrix): Matrix {
  return a[0].map((_, j) => a.map((row) => row[j]))
}

export function identity(n: number): Matrix {
  return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)))
}

/**
 * Eigen-decomposition of a real symmetric matrix by the cyclic Jacobi method.
 * Returns eigenvalues and eigenvectors (columns of `vectors`).
 */
export function eigSymmetric(input: Matrix): { values: number[]; vectors: Matrix } {
  const n = input.length
  const a = input.map((row) => [...row])
  const v = identity(n)
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += a[i][j] ** 2
    if (off < 1e-30) break
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(a[p][q]) < 1e-300) continue
        const theta = (a[q][q] - a[p][p]) / (2 * a[p][q])
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1))
        const c = 1 / Math.sqrt(t * t + 1)
        const s = t * c
        for (let k = 0; k < n; k++) {
          const akp = a[k][p]
          const akq = a[k][q]
          a[k][p] = c * akp - s * akq
          a[k][q] = s * akp + c * akq
        }
        for (let k = 0; k < n; k++) {
          const apk = a[p][k]
          const aqk = a[q][k]
          a[p][k] = c * apk - s * aqk
          a[q][k] = s * apk + c * aqk
        }
        for (let k = 0; k < n; k++) {
          const vkp = v[k][p]
          const vkq = v[k][q]
          v[k][p] = c * vkp - s * vkq
          v[k][q] = s * vkp + c * vkq
        }
      }
    }
  }
  return { values: a.map((row, i) => row[i]), vectors: v }
}

/**
 * Symmetric inverse square root M^(-1/2) = V diag(λ^(-1/2)) Vᵀ. Independent of
 * eigenvector signs and ordering. Returns null when M is (near) singular.
 */
export function invSqrtSymmetric(m: Matrix): Matrix | null {
  const { values, vectors } = eigSymmetric(m)
  const maxValue = Math.max(...values, 1e-300)
  if (Math.min(...values) <= 1e-12 * maxValue) return null
  const n = m.length
  const out: Matrix = Array.from({ length: n }, () => new Array<number>(n).fill(0))
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      let s = 0
      for (let k = 0; k < n; k++) s += (vectors[i][k] * vectors[j][k]) / Math.sqrt(values[k])
      out[i][j] = s
    }
  }
  return out
}
