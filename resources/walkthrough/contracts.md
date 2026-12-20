```rattle
#[total]
pub fn at(&self, index: usize) -> &T
    requires { index < length self.now }
    ensures { specs.IsAt self.now index result.now }
```

The hover finds functions by their name in your workspace. If several have the same name, it says so.
