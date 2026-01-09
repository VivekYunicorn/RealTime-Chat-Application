import type { HttpContext } from '@adonisjs/core/http'
import User from '#models/user'
import hash from '@adonisjs/core/services/hash'

export default class AuthController {
  async register({ request, response }: HttpContext) {
    const { username, email, password } = request.only(['username', 'email', 'password'])

    const user = await User.create({
      username,
      email,
      password: await hash.make(password),
    })

    const token = await User.accessTokens.create(user)

    return response.created({
      message: 'Registration successful',
      user: user.serialize({ fields: ['id', 'username', 'email'] }),
      token: {
        type: token.type,
        value: token.value!.release(),
      },
    })
  }

  async login({ request, response }: HttpContext) {
    const { email, password } = request.only(['email', 'password'])

    const user = await User.findByOrFail('email', email)

    if (!(await hash.verify(user.password, password))) {
      return response.unauthorized({ message: 'Invalid password' })
    }

    const token = await User.accessTokens.create(user)

    return response.ok({
      message: 'Login successful',
      user: user.serialize({ fields: ['id', 'username', 'email'] }),
      token: {
        type: token.type,
        value: token.value!.release(), 
      },
    })
  }

  async logout({ auth, response }: HttpContext) {
    const user = await auth.authenticate()

    if (!user.currentAccessToken) {
      return response.badRequest({ message: 'No active token' })
    }

    await User.accessTokens.delete(user, user.currentAccessToken.identifier)

    return response.ok({ message: 'Logged out successfully' })
  }

  async me({ auth, response }: HttpContext) {
    await auth.authenticate()
    return response.ok({
      user: auth.user!.serialize({ fields: ['id', 'username', 'email'] }),
    })
  }
}