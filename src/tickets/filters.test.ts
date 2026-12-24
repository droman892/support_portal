import { describe, expect, it } from 'vitest';

import { hasFilters, readFilters, sortBy, toQuery, writeFilters } from './filters';

const read = (text: string) => readFilters(new URLSearchParams(text));

describe('filters in the address', () => {
  it('come back unchanged after being written', () => {
    const address =
      'number=123456789&customer=Pine+%26+Oak&status=on_hold&priority=high&agent=4&sort=hours&order=asc&page=3';
    expect(writeFilters(read(address)).toString()).toBe(address);
  });

  it('leave the defaults out', () => {
    expect(writeFilters(read('')).toString()).toBe('');
    expect(hasFilters(read('sort=hours&order=asc&page=2'))).toBe(false);
  });

  it.each([
    'status=deleted',
    'priority=urgent',
    'agent=-1',
    'agent=99999999999',
    'agent=1.5',
    'page=0',
    'page=abc',
    'number=12',
    'sort=password',
    'order=sideways',
  ])('ignore a value the API would refuse: %s', (address) => {
    expect(read(address)).toEqual(read(''));
  });
});

it('sends the names the API uses', () => {
  expect(toQuery(read('number=123456789&agent=4'))).toMatchObject({
    ticket_id: '123456789',
    assigned_agent_id: 4,
    sort: 'updated_at',
    page_size: 30,
  });
});

describe('sortBy', () => {
  it('starts a new column with the useful end first and returns to page 1', () => {
    expect(sortBy(read('page=4'), 'priority')).toMatchObject({ order: 'desc', page: 1 });
    expect(sortBy(read(''), 'customer')).toMatchObject({ order: 'asc' });
  });

  it('turns the current column around', () => {
    expect(sortBy(read('sort=customer&order=asc'), 'customer').order).toBe('desc');
    expect(sortBy(read('sort=customer&order=desc'), 'customer').order).toBe('asc');
  });
});
