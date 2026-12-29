import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { App } from './App'
import { clearAllDatabaseData } from './db/database'
import { useAppStore } from './store/useAppStore'

describe('SHADOW IQ App Integration Flow', () => {
  beforeEach(async () => {
    await clearAllDatabaseData()
    useAppStore.setState({
      initialized: false,
      loading: true,
      route: 'command',
      toasts: [],
    })
  })

  it('loads empty clean workspace, rejects invalid exam entry, accepts valid exam and updates Command Center', async () => {
    const user = userEvent.setup()
    render(<App />)

    await waitFor(() => {
      expect(screen.getByText(/No Examination Data Recorded/i)).toBeInTheDocument()
    })

    // Navigate to Examination Engine
    await user.click(screen.getByRole('button', { name: /Record First Exam/i }))
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Add Examination/i })).toBeInTheDocument()
    })

    await user.click(screen.getByRole('button', { name: /Add Examination/i }))
    await user.type(screen.getByLabelText(/Examination Name/i), 'Integration Mock 50Q')
    const totalInput = screen.getByLabelText(/Total Questions/i)
    await user.clear(totalInput)
    await user.type(totalInput, '50')
    await user.type(screen.getByLabelText(/^Correct/i), '49')
    await user.type(screen.getByLabelText(/^Incorrect/i), '1')
    const unatt = screen.getByLabelText(/^Unattempted/i)
    await user.clear(unatt)
    await user.type(unatt, '1')
    await user.type(screen.getByLabelText(/Time Used/i), '40')

    // Invalid: 49 + 1 + 1 = 51 !== 50 => must reject
    await user.click(screen.getByRole('button', { name: /Save Examination/i }))
    await waitFor(() => {
      expect(screen.getAllByText(/Question count mismatch/i).length).toBeGreaterThan(0)
    })

    // Correct to valid: 44 + 6 + 0 = 50 => 88% accuracy
    const cor = screen.getByLabelText(/^Correct/i)
    const inc = screen.getByLabelText(/^Incorrect/i)
    await user.clear(cor)
    await user.type(cor, '44')
    await user.clear(inc)
    await user.type(inc, '6')
    await user.clear(unatt)
    await user.type(unatt, '0')
    await user.click(screen.getByRole('button', { name: /Save Examination/i }))

    await waitFor(() => {
      expect(screen.getByText('Integration Mock 50Q')).toBeInTheDocument()
      expect(screen.getAllByText('88.0%').length).toBeGreaterThan(0)
    })

    // Navigate back to Command Center and verify real calculated metric
    const commandBtns = screen.getAllByRole('button', { name: /Command/i })
    await user.click(commandBtns[0])
    await waitFor(() => {
      expect(screen.getAllByText('88.0%').length).toBeGreaterThan(0)
    })
  })
})
