import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { FormattedCoachText } from './FormattedCoachText'

describe('FormattedCoachText', () => {
  it('renders headings, bold, italic, bullets, numbered lists, rules, and LaTeX symbols without raw notation', () => {
    const sample = `### **Performance Change Analysis**

Based on your profile for **[DEMO] Police Bharti Sample**, here is how it evolved:

* **Score Trend:** Your trend is **improving** at **+3.875 pp/exam**.
* **Accuracy %:** **77.49%** overall.

---

### **Actionable Next Steps**
1. **Target Mathematics:** Taking 76.7s against target $\\le$65s. Focus on *Time, Speed & Distance*.
2. **Clear Open Mistakes:** You have **4 open entries**.`

    const { container } = render(<FormattedCoachText text={sample} />)

    expect(screen.getByRole('heading', { name: 'Performance Change Analysis' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Actionable Next Steps' })).toBeInTheDocument()
    expect(container.querySelector('hr')).toBeInTheDocument()
    expect(container.querySelector('ul')).toBeInTheDocument()
    expect(container.querySelector('ol')).toBeInTheDocument()
    expect(container.querySelector('strong')?.textContent).toBe('[DEMO] Police Bharti Sample')
    expect(screen.getByText('Time, Speed & Distance').tagName).toBe('EM')

    const text = container.textContent ?? ''
    expect(text).toContain('≤65s')
    expect(text).not.toContain('###')
    expect(text).not.toContain('**')
    expect(text).not.toContain('---')
    expect(text).not.toContain('\\le')
    expect(text).not.toContain('$')
  })
})
