describe('smoke', () => {
  it('runs Jest with the jest-expo preset', () => {
    expect(1 + 1).toBe(2);
  });

  it('resolves the @/ path alias', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const schema: object = require('@/db/schema');
    expect(schema).toBeDefined();
  });
});
