/**
 * Generic provider registry. Every engine (AI, voice, avatar, payments, memory)
 * registers implementations by id so vendors are chosen by configuration,
 * never hard-coded into core logic.
 */
export class ProviderRegistry<P extends { readonly id: string }> {
  private readonly providers = new Map<string, P>();

  constructor(private readonly kind: string) {}

  register(provider: P): this {
    this.providers.set(provider.id, provider);
    return this;
  }

  has(id: string): boolean {
    return this.providers.has(id);
  }

  get(id: string): P {
    const provider = this.providers.get(id);
    if (!provider) {
      throw new Error("No " + this.kind + " provider registered with id '" + id + "'.");
    }
    return provider;
  }

  list(): string[] {
    return [...this.providers.keys()];
  }
}
