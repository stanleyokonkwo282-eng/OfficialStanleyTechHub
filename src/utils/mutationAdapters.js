// React Query calls a mutation function with (variables, context). An upload
// helper's second argument may instead be an explicit Firebase user, so pass
// only the file and never accidentally treat React Query's context as a user.
export const fileOnlyMutation = upload => file => upload(file);
