# Hemoglobin Engine principles

Use these principles to design APIs and review changes. The [README](README.md) describes current capabilities.
A full editor remains a goal.

## 1. Make game code easy to write

Start with a short example from the game developer's perspective. Show how to create a world, spawn an entity,
define its behavior and see the result. Keep storage and scheduling details inside the engine.
If every example repeats the same setup for a routine operation, simplify the API.

## 2. Integrate directly with JavaScript and TypeScript

A web example should run as a plain browser ES module. Offer direct imports in JavaScript without requiring a framework or bundler.
Give TypeScript users types and autocomplete for the same API.
The adapter handles WebAssembly loading and pointers. Share simulation code with the native build.

Test the integration in a real scene. For example, let browser code run the world, pass input and draw a frame on Canvas.
Batch frame data to avoid a separate JS to Blood call for each entity.

## 3. Measure performance

Choose a reproducible scene and measure it under the same conditions before and after optimization.
For movement, useful metrics include tick time, allocation count and the fraction of entities moving.
Measure web data transfers separately. Keep the simpler solution unless the more complex one yields a measurable gain.

## 4. Make the code self-documenting

Use names, types and signatures to explain what a function reads, what it changes and how it reports errors.
Reserve `///` comments for information the signature cannot express. For instance, `Velocity` specifies displacement per tick,
and an entity ID is valid only in its own world. Update the example in the same commit as a contract change.

## 5. Share the world model with the editor

The game and editor should use the same world model and component operations.
A velocity edit in the inspector must pass the same checks as a change from game code.
Describe editable fields, units and constraints alongside the component definition.
Simulations and tests must run without a window or editor.

## 6. Support parallel execution

A system explicitly declares what it reads and writes.
For example, [`movement`](src/systems/motion.blood) reads velocities and updates positions.
Another system may compute velocity statistics at the same time.
A renderer that needs the resulting positions must wait for movement to finish.

Adding systems to a schedule in a particular order creates no dependency.
If a system needs another's result, connect them through `after` or `before`.
Collect accesses from every query. Allow concurrent reads and exclude all other access to values of a type being written.
As soon as a task finishes, give the available worker another compatible task.

Account for shared resources and event order. Define when entity creation and removal become visible to other systems.
Use sequential execution as a reference when checking deterministic systems running in parallel.

## 7. Cover complete workflows

For each feature, specify what users can do from start to finish.
For velocity, cover adding, reading, changing and removing the component while keeping the entity alive,
then cleaning it up when the entity is destroyed. Consider errors and behavior on every supported platform.
Document any parts of the workflow that remain unavailable.

## 8. Test according to risk

Each test protects a specific behavior. Prioritize ECS invariants, subsystem boundaries and regressions.
For example, a stale ID must never modify a new entity after the original one has been removed.
For the web, test loading and data exchange in a browser.
For parallel systems, check results under different execution orders.

We set no coverage percentage target. When the public API already exercises a scenario,
test an internal function separately only if it carries a distinct risk.

## 9. Prefer small Blood traits where appropriate

Describe shared operations and extension points with small Blood traits.
Game code adds types through `impl` or `@derive` without editing a central type list.
For example, `Component` describes a component and `Bundle` specifies how to add a set of components to an entity.
Give systems only the type constraints they need.

Favor composition and generic functions for shared behavior.
Keep concrete types where they are clearer and no useful common contract exists.
Measure the cost of abstractions in hot loops.

## 10. Let the game determine the number of queries

System authors can list any number of typed queries directly in the function arguments.
The engine binds them to the world. For reuse, group queries into named sets and nest those sets as needed.
Every query makes the components, access modes and filters explicit.
Filters inspect metadata without granting access to component values.
Declare reads and writes separately in the query data, even when a filter already names the same type.

When extending the API, verify that game code can add another query without a new trait implementation in the engine.
A shorthand for a common case must never limit the entire system.

## Before merging

- What can a game developer do now, and where can they try it?
- Can they add another query to a system without changing the engine?
- Which limitations remain, and how do they affect the web, editor or parallel execution?
- Which error will the chosen check catch? If the change improves performance, what measurements demonstrate it?
