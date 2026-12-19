import { describe, expect, it } from 'vitest';
import { EventStreamParser } from '../../src/streaming/EventStreamParser.js';

describe('EventStreamParser', () => {
  it('push_withMessageSplitAcrossChunks_shouldDispatchOnce', () => {
    // Arrange
    const parser = new EventStreamParser();

    // Act
    const first = parser.push('event: chan');
    const second = parser.push('ged\ndata: {"version":5}\n');
    const third = parser.push('\n');

    // Assert
    expect([...first, ...second]).toEqual([]);
    expect(third).toEqual([{ event: 'changed', data: '{"version":5}' }]);
  });

  it('push_withCrLfAndComments_shouldIgnoreComments', () => {
    // Arrange
    const parser = new EventStreamParser();

    // Act
    const messages = parser.push(': keep-alive\r\nevent: ping\r\ndata: {}\r\n\r\n');

    // Assert
    expect(messages).toEqual([{ event: 'ping', data: '{}' }]);
  });

  it('push_withCrLfSplitBetweenChunks_shouldNotDispatchTwice', () => {
    // Arrange
    const parser = new EventStreamParser();

    // Act
    const messages = [...parser.push('event: ready\r\ndata: 1\r\n\r'), ...parser.push('\nevent: ping\r\ndata: {}\r\n\r\n')];

    // Assert
    expect(messages).toEqual([{ event: 'ready', data: '1' }, { event: 'ping', data: '{}' }]);
  });

  it('push_withTwoDataLines_shouldJoinWithNewline', () => {
    // Arrange
    const parser = new EventStreamParser();

    // Act
    const messages = parser.push('data: a\ndata:b\n\n');

    // Assert
    expect(messages).toEqual([{ event: 'message', data: 'a\nb' }]);
  });

  it('push_withoutEventField_shouldDefaultToMessage', () => {
    // Arrange
    const parser = new EventStreamParser();

    // Act
    const messages = parser.push('data: x\n\n');

    // Assert
    expect(messages[0]?.event).toBe('message');
  });

  it('push_withBlankLineAndNoData_shouldDispatchNothing', () => {
    // Arrange
    const parser = new EventStreamParser();

    // Act
    const messages = parser.push('event: ping\n\n');

    // Assert
    expect(messages).toEqual([]);
  });
});
