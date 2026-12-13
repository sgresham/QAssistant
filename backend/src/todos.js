import { Todo } from './db.js';

export async function getTodos(req, res) {
  try {
    const todos = await Todo.find({ userId: req.user.id }).sort({ createdAt: -1 });
    res.json(todos);
  } catch (error) {
    console.error('Error listing todos:', error);
    res.status(500).json({ error: error.message });
  }
}

export async function createTodo(req, res) {
  try {
    const text = typeof req.body.text === 'string' ? req.body.text.trim() : '';
    if (!text) {
      return res.status(400).json({ error: 'Task text is required' });
    }
    const todo = await Todo.create({ text, userId: req.user.id });
    res.status(201).json(todo);
  } catch (error) {
    console.error('Error creating todo:', error);
    res.status(500).json({ error: error.message });
  }
}

export async function updateTodo(req, res) {
  try {
    const update = {};
    if (typeof req.body.text === 'string') {
      update.text = req.body.text.trim();
    }
    if (typeof req.body.completed === 'boolean') {
      update.completed = req.body.completed;
    }
    if (Object.keys(update).length === 0) {
      return res.status(400).json({ error: 'No update data provided' });
    }
    const todo = await Todo.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      update,
      { new: true }
    );
    if (!todo) {
      return res.status(404).json({ error: 'Task not found' });
    }
    res.json(todo);
  } catch (error) {
    console.error('Error updating todo:', error);
    res.status(500).json({ error: error.message });
  }
}

export async function deleteTodo(req, res) {
  try {
    const todo = await Todo.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
    if (!todo) {
      return res.status(404).json({ error: 'Task not found' });
    }
    res.json({ message: 'Task deleted' });
  } catch (error) {
    console.error('Error deleting todo:', error);
    res.status(500).json({ error: error.message });
  }
}
