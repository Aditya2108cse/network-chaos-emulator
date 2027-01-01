import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MetricsGrid } from '../components/live/MetricsGrid'
import { BalanceBar } from '../components/live/BalanceBar'
import { EchoTopology } from '../components/topology/EchoTopology'
import { BuilderPage } from '../pages/BuilderPage'
import { DEFAULT_CONFIG } from '../lib/config'
import { FIXTURE_COMPLETED, FIXTURE_PARTITION } from '../lib/fixtures'

describe('UI components', () => {
  it('renders Unavailable for null RTT and 0.00 ms for valid zero RTT', () => {
    const { rerender } = render(<MetricsGrid metrics={FIXTURE_PARTITION.result!.chaos!} />)
    expect(screen.getByText('Unavailable')).toBeInTheDocument()
    expect(screen.getByText(/No intact echo pairs/i)).toBeInTheDocument()

    rerender(<MetricsGrid metrics={FIXTURE_COMPLETED.result!.baseline} />)
    expect(screen.getAllByText('0.00 ms').length).toBeGreaterThanOrEqual(2)
  })

  it('shows packet accounting invariant accurately', () => {
    render(<BalanceBar metrics={FIXTURE_COMPLETED.result!.chaos!} />)
    expect(screen.getByText(/Packet accounting invariant/i)).toBeInTheDocument()
    expect(screen.getByText(/200 sent \+ 0 dup = 200 recv \+ 0 drop \+ 0 in-flight/i)).toBeInTheDocument()
  })

  it('labels topology as synthetic UDP echo and warns on TCP/ICMP filter', () => {
    render(
      <EchoTopology
        config={{ ...DEFAULT_CONFIG, protocol: 'tcp' }}
        phase="chaos"
        isRunning={false}
      />,
    )
    expect(screen.getByText(/Synthetic UDP Echo Topology/i)).toBeInTheDocument()
    expect(screen.getByText(/not physical network discovery/i)).toBeInTheDocument()
    expect(screen.getByText(/zero packets match this filter/i)).toBeInTheDocument()
  })

  it('blocks invalid Builder submission and submits valid config', async () => {
    const user = userEvent.setup()
    const onCreate = vi.fn().mockResolvedValue(undefined)
    const onSaveProfile = vi.fn().mockResolvedValue(undefined)

    render(
      <BuilderPage
        initialConfig={{ ...DEFAULT_CONFIG, duration: 3, pps: 100, latency_ms: 10, jitter_ms: 0, loss_p: 0 }}
        onCreate={onCreate}
        onSaveProfile={onSaveProfile}
        backendStatus="connected"
      />,
    )

    const lossInput = screen.getByLabelText(/Packet Loss/i)
    await user.clear(lossInput)
    await user.type(lossInput, '150')
    await user.click(screen.getByRole('button', { name: /Create & Start Simulation/i }))
    expect(onCreate).not.toHaveBeenCalled()
    expect(screen.getByText(/between 0 and 100/i)).toBeInTheDocument()

    await user.clear(lossInput)
    await user.type(lossInput, '0')
    await user.click(screen.getByRole('button', { name: /Create & Start Simulation/i }))
    expect(onCreate).toHaveBeenCalledTimes(1)
    expect(onCreate).toHaveBeenCalledWith(
      expect.objectContaining({ duration: 3, pps: 100, latency_ms: 10, loss_p: 0 }),
      true,
    )
  })
})
