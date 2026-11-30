import { render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { RouterProvider } from 'react-router-dom'
import { router } from './router'
import { store } from './store/store'

test('renders the home page', async () => {
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>
  )
  expect(
    (await screen.findAllByRole('heading', { name: /Lucas Gansberg/i })).length
  ).toBeGreaterThan(0)
})
