import { simulateBankrolls, type SimulationInput } from './kelly'

self.onmessage = (event: MessageEvent<{ id: number; input: SimulationInput }>) => {
  self.postMessage({ id: event.data.id, result: simulateBankrolls(event.data.input) })
}
