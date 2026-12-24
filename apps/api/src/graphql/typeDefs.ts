export const typeDefs = `#graphql
  scalar JSON

  type Query {
    health: String!
    pullChanges(input: PullChangesInput!): PullChangesResult!
    pullDecks(since: String!): PullDecksResult!
  }

  type Mutation {
    createCollection(input: CreateCollectionInput!): Collection!
    pushEvents(input: PushEventsInput!): PushEventsResult!
    saveDeck(input: SaveDeckInput!): SaveDeckResult!
  }

  type Subscription {
    ping: String!
  }

  input CreateCollectionInput {
    id: String!
    name: String!
  }

  type Collection {
    id: String!
    name: String!
  }

  input PushEventInput {
    eventId: String!
    collectionId: String!
    entityType: String!
    entityId: String!
    op: String!
    payload: JSON
    clientTs: String!
    actorUserId: String!
  }

  input PushEventsInput {
    deviceId: String!
    events: [PushEventInput!]!
  }

  type PushAck {
    eventId: String!
    status: String!
    reason: String
  }

  type PushEventsResult {
    serverCursor: String!
    acks: [PushAck!]!
  }

  input PullChangesInput {
    deviceId: String!
    sinceCursor: String!
    collectionIds: [String!]!
  }

  type PulledChange {
    collectionId: String!
    entityType: String!
    entityId: String!
    op: String!
    payload: JSON
    serverTs: String!
    serverCursor: String!
  }

  type PullChangesResult {
    nextCursor: String!
    changes: [PulledChange!]!
  }

  "Un mazzo dell'utente. Senza data: rimosso."
  type Deck {
    id: String!
    data: JSON
    updatedAt: String!
  }

  input SaveDeckInput {
    id: String!
    "Assente o null: rimuove il mazzo."
    data: JSON
    updatedAt: String!
  }

  type SaveDeckResult {
    saved: Boolean!
    "La versione del server, se era piu' recente di quella inviata."
    current: Deck
  }

  type PullDecksResult {
    next: String!
    decks: [Deck!]!
  }
`;
