export class BareMuxConnection {
  constructor(workerPath: string)
  setTransport(transportModulePath: string, args: unknown[]): Promise<void>
  getTransport(): Promise<string>
}
