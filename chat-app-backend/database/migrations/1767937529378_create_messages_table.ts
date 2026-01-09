import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'messages'

  async up() {
    this.schema.createTable('messages', (table) => {
    table.increments('id').primary()
    table.integer('sender_id').unsigned().references('users.id').notNullable()
    table.integer('receiver_id').unsigned().references('users.id').nullable() 
    table.boolean('is_group').defaultTo(false)
    table.text('content').notNullable()
    table.timestamp('created_at', { useTz: true })
  })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}